"use client";

import type { UnreadCount } from "@/types";
import { io, type Socket } from "socket.io-client";

const SOCKET_REQUEST_TIMEOUT = 10000;
const RECONNECT_DELAY = 2000;
// 401 后最多换两次 token：再不行就是 token 本身有问题，继续重试只会刷屏
const MAX_AUTH_RETRIES = 2;

/** 后端载荷一律 snake_case，这里照抄线上字段名，别在传输层做驼峰转换 */
export interface MessageSocketUser {
  id?: string;
  username?: string;
  nickname?: string | null;
  avatar?: string | null;
}

export interface MessageSocketListItem {
  id: string;
  conversation_id?: string;
  sender_id?: string | null;
  receiver_id?: string | null;
  sender?: MessageSocketUser | null;
  receiver?: MessageSocketUser | null;
  counterpart_id?: string;
  content?: string;
  message_kind?: string;
  payload?: Record<string, unknown> | null;
  type?: string;
  is_read?: boolean;
  is_broadcast?: boolean;
  title?: string;
  metadata?: Record<string, unknown> | null;
  created_at?: string;
  updated_at?: string;
  read_at?: string;
  recalled_at?: string;
  recalled_by_id?: string;
  recall_reason?: string;
  is_recalled?: boolean;
  target_id?: string;
  target_type?: string;
  notification_type?: string;
}

export interface MessageSocketConnectedPayload {
  message: string;
  user: MessageSocketUser;
}

export interface MessageSocketErrorPayload {
  message?: string;
  code?: string;
}

export type MessageSocketUnreadPayload = Partial<UnreadCount>;

export interface MessageSocketPrivateConversationPayload {
  conversation_id?: string;
  counterpart_id?: string;
  counterpart?: MessageSocketUser | null;
  latest_message?: MessageSocketListItem | null;
  unread_count?: number;
  last_message_at?: string | null;
}

export interface MessageSocketCursorMeta {
  limit?: number;
  has_more?: boolean;
  next_cursor?: string | null;
}

/**
 * 游标分页响应：后端过渡期 list 与 data 是同一份切片，
 * data 会在前端迁移完成后删除，优先读 list。
 */
export interface MessageSocketCursorResponse<T> {
  list?: T[];
  data?: T[];
  meta?: MessageSocketCursorMeta;
}

export type MessageSocketPrivateConversationsResponse =
  MessageSocketCursorResponse<MessageSocketPrivateConversationPayload>;

export type MessageSocketPrivateHistoryResponse =
  MessageSocketCursorResponse<MessageSocketListItem>;

export type MessageSocketError = Error & { code?: string };

/** 后端错误帧是 {message, code}，正常载荷没有 code，靠这个区分 */
function toSocketError(payload: MessageSocketErrorPayload): MessageSocketError {
  const error = new Error(
    payload.message || payload.code || "Message socket error",
  ) as MessageSocketError;
  error.code = payload.code;
  return error;
}

function isErrorPayload(value: unknown): value is MessageSocketErrorPayload {
  if (!value || typeof value !== "object") return false;
  const code = (value as MessageSocketErrorPayload).code;
  return typeof code === "string" && /^[A-Z][A-Z0-9_]*$/.test(code);
}

function describeToken(token: string | null | undefined): string {
  if (!token) return "没有 token";
  const parts = token.split(".");
  if (parts.length !== 3) return `不是 JWT（长度 ${token.length}）`;

  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as Record<string, unknown>;
    const exp = typeof payload.exp === "number" ? payload.exp : null;
    const left = exp === null ? "无 exp" : `剩余 ${Math.round(exp - Date.now() / 1000)}s`;
    const owner = payload.uid
      ? `uid=${String(payload.uid)}`
      : "无 uid（不是这套后端签发的）";
    return `${owner} · ${left}`;
  } catch {
    return "载荷解析失败";
  }
}

function resolveMessageSocketUrl(): string {
  if (typeof window === "undefined") {
    return "";
  }

  const rawBaseUrl =
    process.env.NEXT_PUBLIC_API_BASE_URL?.trim() || window.location.origin;

  try {
    const url = new URL(rawBaseUrl, window.location.origin);
    const apiIndex = url.pathname.toLowerCase().indexOf("/api");

    url.pathname = apiIndex >= 0 ? url.pathname.slice(0, apiIndex) || "/" : "/";
    url.search = "";
    url.hash = "";

    // namespace 写在 URL 路径上，传输协议仍走 /socket.io/
    return `${url.toString().replace(/\/$/, "")}/ws-message`;
  } catch {
    return `${window.location.origin}/ws-message`;
  }
}

class MessageSocketClient {
  private socket: Socket | null = null;

  private token: string | null = null;

  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  private isManualDisconnect = false;

  private tokenRefresher: (() => Promise<string | null>) | null = null;

  private authRetryInFlight = false;

  private authRetryCount = 0;

  private visibilityHandler: (() => void) | null = null;

  private onlineHandler: (() => void) | null = null;

  private offlineHandler: (() => void) | null = null;

  connect(token: string): Socket {
    if (this.socket && this.token === token) {
      if (!this.socket.connected) {
        this.socket.connect();
      }

      return this.socket;
    }

    this.disconnect();

    this.token = token;
    this.isManualDisconnect = false;
    this.authRetryCount = 0;
    this.authRetryInFlight = false;

    this.socket = io(resolveMessageSocketUrl(), {
      path: "/socket.io/",
      // 只用 ws：这台后端的 polling 握手会静默挂起，放进 transports 只会让开局卡到超时
      transports: ["websocket"],
      // 用函数形式：刷新过 token 后重连会自动带上新值
      auth: (cb) => cb({ token: this.token ?? "" }),
      reconnection: true,
      // 无限重连：网络回来就该自己接上，不该等用户刷新页面
      reconnectionAttempts: Infinity,
      reconnectionDelay: RECONNECT_DELAY,
      reconnectionDelayMax: 10000,
      timeout: 15000,
    });

    this.setupEventHandlers();
    this.setupVisibilityHandler();
    this.setupNetworkHandlers();

    return this.socket;
  }

  private setupEventHandlers() {
    if (!this.socket) return;

    this.socket.on("disconnect", (reason) => {
      // 手动断开（登出）不重连
      if (this.isManualDisconnect) {
        return;
      }

      // 服务端主动踢人不会自动重连，要自己补
      if (
        reason === "io client disconnect" ||
        reason === "io server disconnect"
      ) {
        this.scheduleReconnect();
      }
    });

    this.socket.on("connect", () => {
      this.authRetryCount = 0;
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
    });

    this.socket.on("connect_error", (error: Error & { data?: unknown }) => {
      const data = error?.data as { status_code?: number } | undefined;
      console.warn(
        "MessageSocket: connect_error",
        error?.message,
        data,
        "| 后端:",
        process.env.NEXT_PUBLIC_API_BASE_URL,
        "| token:",
        describeToken(this.token),
      );

      // 401 = token 被拒（过期，或压根不是这套后端签发的）。先换 token 再重连，
      // 换不到就收手 —— 无限重连只会刷一条同样的日志。
      if (
        data?.status_code === 401 ||
        /invalid token|please log in/i.test(error?.message ?? "")
      ) {
        void this.handleAuthFailure(error?.message ?? "");
      }
    });

    this.socket.on("error", (payload: MessageSocketErrorPayload) => {
      console.warn(
        "MessageSocket: server error",
        payload?.code,
        payload?.message,
      );
    });
  }

  private setupVisibilityHandler() {
    if (typeof document === "undefined") return;

    if (this.visibilityHandler) {
      document.removeEventListener("visibilitychange", this.visibilityHandler);
    }

    this.visibilityHandler = () => {
      if (document.visibilityState === "visible") {
        if (
          this.socket &&
          !this.socket.connected &&
          this.token &&
          !this.isManualDisconnect
        ) {
          this.socket.connect();
        }
      }
    };

    document.addEventListener("visibilitychange", this.visibilityHandler);
  }

  private setupNetworkHandlers() {
    if (typeof window === "undefined") return;

    if (this.onlineHandler) {
      window.removeEventListener("online", this.onlineHandler);
    }
    if (this.offlineHandler) {
      window.removeEventListener("offline", this.offlineHandler);
    }

    this.onlineHandler = () => {
      if (
        this.socket &&
        !this.socket.connected &&
        this.token &&
        !this.isManualDisconnect
      ) {
        this.socket.connect();
      }
    };

    this.offlineHandler = () => {
      console.warn("MessageSocket: network offline");
    };

    window.addEventListener("online", this.onlineHandler);
    window.addEventListener("offline", this.offlineHandler);
  }

  /** 由 store 注入：401 时用它换新 token（返回 null 表示换不到） */
  setTokenRefresher(refresher: (() => Promise<string | null>) | null) {
    this.tokenRefresher = refresher;
  }

  /** 401：先换 access token 再重连；换不到就收手，别无限刷同一条错误 */
  private async handleAuthFailure(message: string): Promise<void> {
    if (this.authRetryInFlight || this.isManualDisconnect) return;

    if (this.authRetryCount >= MAX_AUTH_RETRIES) {
      console.warn(
        "MessageSocket: token 仍被拒，停止重连（大概率是用另一套后端签发的 token）",
        message,
      );
      this.disconnect();
      return;
    }

    this.authRetryCount += 1;
    this.authRetryInFlight = true;

    try {
      const nextToken = await this.tokenRefresher?.();
      if (!nextToken) {
        console.warn("MessageSocket: 刷新 token 失败，停止重连");
        this.disconnect();
        return;
      }

      this.token = nextToken;
      this.socket?.connect();
    } finally {
      this.authRetryInFlight = false;
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || this.isManualDisconnect) return;

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.socket && !this.socket.connected && this.token) {
        this.socket.connect();
      }
    }, RECONNECT_DELAY);
  }

  disconnect() {
    this.isManualDisconnect = true;

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.visibilityHandler && typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.visibilityHandler);
    }
    this.visibilityHandler = null;

    if (typeof window !== "undefined") {
      if (this.onlineHandler) {
        window.removeEventListener("online", this.onlineHandler);
      }
      if (this.offlineHandler) {
        window.removeEventListener("offline", this.offlineHandler);
      }
    }
    this.onlineHandler = null;
    this.offlineHandler = null;

    this.socket?.disconnect();
    this.socket = null;
    this.token = null;
    this.authRetryCount = 0;
    this.authRetryInFlight = false;
  }

  /**
   * 请求 + ack 回调：服务端对业务事件都回 ack（内容与同名响应事件一致）。
   * 不要再靠「监听响应事件」配对 —— privateMessage 既是 ack 内容也是别人的广播，
   * 一旦同时有两个请求就分不清谁是谁的。
   */
  request<TResponse>(
    eventName: string,
    payload?: Record<string, unknown>,
    timeoutMs = SOCKET_REQUEST_TIMEOUT,
  ): Promise<TResponse> {
    return new Promise<TResponse>((resolve, reject) => {
      const socket = this.socket;

      if (!socket || !socket.connected) {
        reject(new Error("Message websocket is not connected"));
        return;
      }

      let settled = false;
      const timer = setTimeout(() => {
        if (settled) {
          return;
        }

        settled = true;
        reject(new Error(`Message websocket request timed out: ${eventName}`));
      }, timeoutMs);

      socket.emit(eventName, payload ?? {}, (response: unknown) => {
        if (settled) {
          return;
        }

        settled = true;
        clearTimeout(timer);

        if (isErrorPayload(response)) {
          reject(toSocketError(response));
          return;
        }

        resolve(response as TResponse);
      });
    });
  }

  /** 发私信：to_user_id 必须字符串 uid，message_kind 别写成 messageKind */
  sendPrivateMessage(
    toUserId: string,
    content: string,
    messageKind = "text",
    payload?: Record<string, unknown>,
  ): Promise<MessageSocketListItem> {
    return this.request<MessageSocketListItem>("sendMessage", {
      to_user_id: toUserId,
      type: "private",
      message_kind: messageKind,
      content,
      ...(payload ? { payload } : {}),
    });
  }

  markPrivateMessagesRead(messageIds: string[]): Promise<unknown> {
    if (messageIds.length === 0) return Promise.resolve(null);
    return this.request("readPrivateMessages", { message_ids: messageIds });
  }

  readPrivateConversation(userId: string): Promise<unknown> {
    return this.request("readPrivateConversation", { user_id: userId });
  }

  recallPrivateMessage(
    messageId: string,
    reason?: string,
  ): Promise<MessageSocketListItem> {
    return this.request<MessageSocketListItem>("recallPrivateMessage", {
      message_id: messageId,
      ...(reason ? { reason } : {}),
    });
  }

  // 订阅类事件服务端只回 userStatus，不保证 ack，走裸 emit
  subscribeUserStatus(userId: string) {
    this.emit("subscribeUserStatus", { user_id: userId });
  }

  unsubscribeUserStatus(userId: string) {
    this.emit("unsubscribeUserStatus", { user_id: userId });
  }

  emit(eventName: string, payload?: Record<string, unknown>) {
    const socket = this.socket;

    if (!socket || !socket.connected) {
      console.warn(`MessageSocket: Cannot emit ${eventName}, not connected`);
      return;
    }

    socket.emit(eventName, payload);
  }

  get instance() {
    return this.socket;
  }

  get isConnected(): boolean {
    return Boolean(this.socket?.connected);
  }
}

export const messageSocketClient = new MessageSocketClient();
