"use client";

import {
  messageControllerBlockPrivateUser,
  messageControllerGetPrivateConversation,
  messageControllerMarkPrivateMessagesRead,
  messageControllerSendPrivateMessage,
  reportControllerCreate,
  uploadControllerUploadFile,
  userControllerFindOne,
} from "@/api";
import { getImageUrl } from "@/types/image";
import type {
  ComposerImageItem,
  MessageCenterCopy,
  PrivateHistoryItem,
  PrivateUserStatus,
} from "@/components/message/MessageCenter.types";
import {
  getMessageDayKey,
  getMessageDayLabel,
  resolveMessageImageUrl,
  resolveMessageImageUrls,
} from "@/components/message/MessageCenter.utils";
import { MessagePrivateDetailRoutePane } from "@/components/message/MessagePrivateDetailRoutePane";
import { useIsMobile } from "@/hooks";
import { useImageCompression } from "@/hooks/useImageCompression";
import { useRouter } from "@/i18n/routing";
import { getErrorMessage, showToast } from "@/lib";
import {
  buildMessageHrefFromItem,
  resolveMessageRouteType,
} from "@/lib/message-routes";
import {
  messageSocketClient,
  type MessageSocketListItem,
} from "@/lib/message-socket";
import { openLoginDialog } from "@/lib/modal-helpers";
import { hasMeaningfulRichTextContent } from "@/lib/rich-text";
import { useMessageNotificationStore, useUserStore } from "@/stores";
import type {
  MessageDropdownItem,
  MessageTab,
} from "@/stores/useMessageNotificationStore";
import { useLocale, useTranslations } from "next-intl";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

type PrivateHistorySourceItem = import("@/api").DtoPrivateMessageDto;

function buildPrivateHistoryCursor(items: PrivateHistoryItem[]): string | null {
  const oldestItem = items[0];

  if (
    !oldestItem?.id ||
    !oldestItem.createdAt ||
    typeof window === "undefined"
  ) {
    return null;
  }

  try {
    return window.btoa(
      JSON.stringify({
        time: oldestItem.createdAt,
        id: oldestItem.id,
      }),
    );
  } catch {
    return null;
  }
}

function resolvePrivateHistoryCursor(
  nextCursor: unknown,
  items: PrivateHistoryItem[],
): string | null {
  if (typeof nextCursor === "string" && nextCursor.trim()) {
    return nextCursor;
  }

  return buildPrivateHistoryCursor(items);
}

function normalizePrivateHistoryItem(
  item: PrivateHistorySourceItem | MessageSocketListItem,
): PrivateHistoryItem | null {
  if (!item.id) {
    return null;
  }

  const imageUrl = resolveMessageImageUrl(item.payload);
  if (!item.content && !imageUrl && !item.is_recalled) {
    return null;
  }

  return {
    id: item.id,
    senderId: item.sender_id ?? undefined,
    receiverId: item.receiver_id ?? undefined,
    content: item.content,
    messageKind: item.message_kind,
    payload: (item.payload ?? undefined) as PrivateHistoryItem["payload"],
    createdAt: item.created_at,
    isRead: item.is_read,
    recalledAt: item.recalled_at,
    recallReason: item.recall_reason,
    isRecalled: item.is_recalled,
  };
}

function matchesPendingPrivateMessage(
  pending: PrivateHistoryItem,
  incoming: PrivateHistoryItem,
): boolean {
  if (!pending.pending) {
    return false;
  }

  if (
    pending.senderId !== incoming.senderId ||
    pending.messageKind !== incoming.messageKind ||
    (pending.content || "") !== (incoming.content || "")
  ) {
    return false;
  }

  const pendingUrls = resolveMessageImageUrls(pending.payload);
  const incomingUrls = resolveMessageImageUrls(incoming.payload);

  if (pendingUrls.length !== incomingUrls.length) {
    return false;
  }

  return pendingUrls.every((url, index) => url === incomingUrls[index]);
}

function resolveInitialTab(
  queryTab: string | null,
  routeType: MessageTab | null,
): MessageTab {
  if (
    queryTab === "all" ||
    queryTab === "notification" ||
    queryTab === "private" ||
    queryTab === "system"
  ) {
    return queryTab;
  }

  return routeType ?? "all";
}

export function MessageCenterDetailRouteClient() {
  const tCommon = useTranslations("common");
  const tMsg = useTranslations("messageDropdown");
  const tTime = useTranslations("time");
  const locale = useLocale();
  const isMobile = useIsMobile();
  const router = useRouter();
  const searchParams = useSearchParams();
  const params = useParams<{ type?: string | string[]; id?: string | string[] }>();
  const routeType = resolveMessageRouteType(
    typeof params.type === "string" ? params.type : null,
  );
  const routeId = typeof params.id === "string" ? params.id : null;
  const selectedTab = resolveInitialTab(searchParams.get("tab"), routeType);
  const copy = useMemo<MessageCenterCopy>(
    () => ({
      title: tMsg("center.title"),
      subtitle: tMsg("center.subtitle"),
      searchPlaceholder: tMsg("center.searchPlaceholder"),
      chatList: tMsg("center.chatList"),
      detailPlaceholder: tMsg("center.detailPlaceholder"),
      privatePlaceholder: tMsg("center.privatePlaceholder"),
      noConversation: tMsg("center.noConversation"),
      noMessages: tMsg("center.noMessages"),
      noResults: tMsg("center.noResults"),
      markAll: tMsg("center.markAll"),
      privateHeader: tMsg("center.privateHeader"),
      notificationHeader: tMsg("center.notificationHeader"),
      realtime: tMsg("center.realtime"),
      emptyThread: tMsg("center.emptyThread"),
      lastSeenRecently: tMsg("center.lastSeenRecently"),
      composerPlaceholder: tMsg("center.composerPlaceholder"),
      unreadSuffix: tMsg("center.unreadSuffix"),
      uploadImage: tMsg("center.uploadImage"),
      removeImage: tMsg("center.removeImage"),
      uploadingImage: tMsg("center.uploadingImage"),
      imageMessage: tMsg("center.imageMessage"),
      jumpToLatest: tMsg("center.jumpToLatest"),
      newMessagesSuffix: tMsg("center.newMessagesSuffix"),
      online: tMsg("center.online"),
      recall: tMsg("center.recall"),
      recalledMessage: tMsg("center.recalledMessage"),
      recalledMessageByOther: tMsg("center.recalledMessageByOther"),
      recalledPreview: tMsg("center.recalledPreview"),
      recallReasonDefault: tMsg("center.recallReasonDefault"),
      sendFailed: tMsg("center.sendFailed"),
      recallFailed: tMsg("center.recallFailed"),
      imageOnlyPreview: tMsg("center.imageOnlyPreview"),
    }),
    [tMsg],
  );
  const user = useUserStore((state) => state.user);
  const isAuthenticated = useUserStore((state) => state.isAuthenticated);
  const unreadCount = useMessageNotificationStore((state) => state.unreadCount);
  const socketConnected = useMessageNotificationStore(
    (state) => state.socketConnected,
  );
  const messages = useMessageNotificationStore(
    (state) => state.centerMessagesByTab[selectedTab],
  );
  const markAllAsRead = useMessageNotificationStore((state) => state.markAllAsRead);
  const fetchUnreadCount = useMessageNotificationStore(
    (state) => state.fetchUnreadCount,
  );

  const [privateHistory, setPrivateHistory] = useState<PrivateHistoryItem[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [privateHistoryCursor, setPrivateHistoryCursor] = useState<
    string | null
  >(null);
  const [hasMorePrivateHistory, setHasMorePrivateHistory] = useState(false);
  const [isLoadingOlderHistory, setIsLoadingOlderHistory] = useState(false);
  const [composerValue, setComposerValue] = useState("");
  const [composerImages, setComposerImages] = useState<ComposerImageItem[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [isUploadingImages, setIsUploadingImages] = useState(false);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [blockSubmitting, setBlockSubmitting] = useState(false);
  const [selectedUserStatus, setSelectedUserStatus] =
    useState<PrivateUserStatus | null>(null);
  const [pendingPrivateTarget, setPendingPrivateTarget] = useState<{
    id: string;
    title: string;
    avatarUrl?: string;
    counterpartId: string;
  } | null>(null);
  const composerImagesRef = useRef<ComposerImageItem[]>([]);
  const { compressImages, validateFiles } = useImageCompression();

  const pendingPrivateItem = useMemo<MessageDropdownItem | null>(() => {
    if (!pendingPrivateTarget) {
      return null;
    }

    return {
      id: `pending-${pendingPrivateTarget.counterpartId}`,
      type: "private",
      title: pendingPrivateTarget.title,
      content: "",
      createdAt: "",
      isRead: true,
      href: buildMessageHrefFromItem(
        {
          id: `pending-${pendingPrivateTarget.counterpartId}`,
          type: "private",
          counterpartId: pendingPrivateTarget.counterpartId,
        },
        "private",
      ),
      avatarUrl: pendingPrivateTarget.avatarUrl,
      counterpartId: pendingPrivateTarget.counterpartId,
      unreadCount: 0,
      messageKind: undefined,
      payload: null,
      recalledAt: undefined,
      isRecalled: false,
    };
  }, [pendingPrivateTarget]);

  useEffect(() => {
    if (routeType !== "private" || !routeId || !isAuthenticated) {
      setPendingPrivateTarget(null);
      return;
    }

    const existingConversation = messages.find(
      (item) =>
        item.type === "private" &&
        item.counterpartId === routeId,
    );
    if (existingConversation) {
      setPendingPrivateTarget(null);
      return;
    }

    let cancelled = false;

    const loadTargetUser = async () => {
      try {
        const response = await userControllerFindOne({
          path: { id: String(routeId) },
        });
        const targetUser = response?.data?.data;

        if (cancelled || !targetUser?.id) {
          return;
        }

        setPendingPrivateTarget({
          id: `pending-${String(targetUser.id)}`,
          title: targetUser.nickname || targetUser.username || tMsg("untitled"),
          avatarUrl: getImageUrl(targetUser.avatar, "large") || undefined,
          counterpartId: String(targetUser.id),
        });
      } catch (error) {
        console.error("Failed to load private message target:", error);
        if (!cancelled) {
          setPendingPrivateTarget(null);
        }
      }
    };

    void loadTargetUser();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, messages, routeId, routeType, tMsg]);

  const selectedItem = useMemo(() => {
    if (!routeType || !routeId) {
      return null;
    }

    if (routeType === "private") {
      return (
        messages.find(
          (item) =>
            item.type === "private" &&
            item.counterpartId === routeId,
        ) ||
        pendingPrivateItem ||
        null
      );
    }

    return (
      messages.find(
        (item) => item.type === routeType && item.id === routeId,
      ) || null
    );
  }, [messages, pendingPrivateItem, routeId, routeType]);

  const selectedPrivateCounterpartId =
    selectedItem?.type === "private"
      ? (selectedItem.counterpartId ?? null)
      : null;
  const isMobileDetailOpen = isMobile && Boolean(selectedItem);

  useEffect(() => {
    composerImagesRef.current = composerImages;
  }, [composerImages]);

  useEffect(() => {
    return () => {
      composerImagesRef.current.forEach((item) => {
        URL.revokeObjectURL(item.previewUrl);
      });
    };
  }, []);

  useEffect(() => {
    if (!selectedPrivateCounterpartId) {
      setPrivateHistory([]);
      setPrivateHistoryCursor(null);
      setHasMorePrivateHistory(false);
      setSelectedUserStatus(null);
      setComposerImages((current) => {
        current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
        return [];
      });
      return;
    }

    let cancelled = false;

    const loadHistory = async () => {
      setDetailLoading(true);
      try {
        const restResponse = await messageControllerGetPrivateConversation({
          path: { user_id: String(selectedPrivateCounterpartId) },
          query: { limit: 50 },
        });
        const nextHistorySource =
          restResponse?.data?.data?.list ?? restResponse?.data?.data?.data ?? [];
        const nextMeta = restResponse?.data?.data?.meta;

        const nextHistory = nextHistorySource
          .map(normalizePrivateHistoryItem)
          .filter((item): item is PrivateHistoryItem => item !== null)
          .sort((a, b) => {
            const aTime = new Date(a.createdAt || 0).getTime();
            const bTime = new Date(b.createdAt || 0).getTime();
            return aTime - bTime;
          });

        if (cancelled) {
          return;
        }

        setPrivateHistory(nextHistory);
        setHasMorePrivateHistory(Boolean(nextMeta?.has_more));
        setPrivateHistoryCursor(
          resolvePrivateHistoryCursor(nextMeta?.next_cursor, nextHistory),
        );

        const unreadIds = nextHistory
          .filter(
            (item) =>
              item.receiverId != null &&
              user?.id != null &&
              item.receiverId === user.id &&
              !item.isRead,
          )
          .map((item) => item.id);

        if (unreadIds.length > 0) {
          try {
            if (messageSocketClient.isConnected) {
              await messageSocketClient.markPrivateMessagesRead(unreadIds);
            } else {
              await messageControllerMarkPrivateMessagesRead({
                body: {
                  message_ids: unreadIds.map(String),
                  action: "read",
                },
              });
            }
          } catch (markError) {
            console.error("Failed to mark private messages read:", markError);
          }

          useMessageNotificationStore.setState((state) => ({
            centerMessages: state.centerMessages.map((message) =>
              message.type === "private" &&
              message.counterpartId === selectedPrivateCounterpartId
                ? { ...message, isRead: true, unreadCount: 0 }
                : message,
            ),
            centerMessagesByTab: {
              all: state.centerMessagesByTab.all.map((message) =>
                message.type === "private" &&
                message.counterpartId === selectedPrivateCounterpartId
                  ? { ...message, isRead: true, unreadCount: 0 }
                  : message,
              ),
              notification: state.centerMessagesByTab.notification,
              private: state.centerMessagesByTab.private.map((message) =>
                message.counterpartId === selectedPrivateCounterpartId
                  ? { ...message, isRead: true, unreadCount: 0 }
                  : message,
              ),
              system: state.centerMessagesByTab.system,
            },
          }));

          void fetchUnreadCount();
        }
      } catch (error) {
        console.error("Failed to fetch private history:", error);
        if (!cancelled) {
          setPrivateHistory([]);
        }
      } finally {
        if (!cancelled) {
          setDetailLoading(false);
        }
      }
    };

    void loadHistory();

    return () => {
      cancelled = true;
    };
  }, [fetchUnreadCount, selectedPrivateCounterpartId, user?.id]);

  useEffect(() => {
    if (!selectedPrivateCounterpartId) {
      setSelectedUserStatus(null);
      return;
    }

    const socket = messageSocketClient.instance;
    if (!socket?.connected) {
      return;
    }

    const targetUserId = selectedPrivateCounterpartId;

    const handleUserStatus = (payload: {
      user_id?: string;
      is_online?: boolean;
      last_seen_at?: string | null;
    }) => {
      if (payload.user_id !== targetUserId) {
        return;
      }

      setSelectedUserStatus({
        userId: targetUserId,
        isOnline: Boolean(payload.is_online),
        lastSeenAt: payload.last_seen_at ?? null,
      });
    };

    socket.on("userStatus", handleUserStatus);
    socket.on("userStatusChanged", handleUserStatus);
    messageSocketClient.subscribeUserStatus(targetUserId);

    return () => {
      messageSocketClient.unsubscribeUserStatus(targetUserId);
      socket.off("userStatus", handleUserStatus);
      socket.off("userStatusChanged", handleUserStatus);
    };
  }, [selectedPrivateCounterpartId, socketConnected]);

  useEffect(() => {
    if (!selectedPrivateCounterpartId) {
      return;
    }

    const socket = messageSocketClient.instance;
    if (!socket) {
      return;
    }

    const handlePrivateMessage = (payload: PrivateHistorySourceItem) => {
      // socket 推来的就是私信 DTO，和 REST 同构，共用一套归一化
      const incoming = normalizePrivateHistoryItem(payload);
      if (!incoming) {
        return;
      }

      const counterpartId = selectedPrivateCounterpartId;
      const viewerId = user?.id;
      const matched =
        (incoming.senderId === counterpartId &&
          incoming.receiverId === viewerId) ||
        (incoming.senderId === viewerId &&
          incoming.receiverId === counterpartId);

      if (!matched) {
        return;
      }

      setPrivateHistory((prev) => {
        if (prev.some((item) => item.id === incoming.id && !item.pending)) {
          return prev;
        }

        const pendingCandidates = prev
          .map((item, index) => ({ item, index }))
          .filter(({ item }) => matchesPendingPrivateMessage(item, incoming))
          .sort((a, b) => {
            const aTime = new Date(a.item.createdAt || 0).getTime();
            const bTime = new Date(b.item.createdAt || 0).getTime();
            return bTime - aTime;
          });
        const pendingIndex = pendingCandidates[0]?.index ?? -1;

        if (pendingIndex >= 0) {
          const nextHistory = [...prev];
          nextHistory[pendingIndex] = incoming;
          return nextHistory;
        }

        return [...prev, incoming];
      });
    };

    const handlePrivateMessageRecalled = (payload: {
      id?: string;
      recalled_at?: string;
      recall_reason?: string;
      is_recalled?: boolean;
    }) => {
      if (!payload.id) {
        return;
      }

      setPrivateHistory((prev) =>
        prev.map((item) =>
          item.id === payload.id
            ? {
                ...item,
                isRecalled: true,
                recalledAt: payload.recalled_at ?? item.recalledAt,
                recallReason: payload.recall_reason ?? item.recallReason,
              }
            : item,
        ),
      );
    };

    socket.on("privateMessage", handlePrivateMessage);
    socket.on("privateMessageRecalled", handlePrivateMessageRecalled);

    return () => {
      socket.off("privateMessage", handlePrivateMessage);
      socket.off("privateMessageRecalled", handlePrivateMessageRecalled);
    };
  }, [selectedPrivateCounterpartId, user?.id]);

  const groupedPrivateHistory = useMemo(
    () =>
      privateHistory.map((item, index) => {
        const previousItem = privateHistory[index - 1];
        const dayKey = getMessageDayKey(item.createdAt);
        const previousDayKey = getMessageDayKey(previousItem?.createdAt);

        return {
          item,
          showDayDivider: index === 0 || dayKey !== previousDayKey,
          dayLabel: getMessageDayLabel(item.createdAt, locale),
        };
      }),
    [locale, privateHistory],
  );

  const handleLoadOlderHistory = async () => {
    if (
      !selectedPrivateCounterpartId ||
      !privateHistoryCursor ||
      !hasMorePrivateHistory ||
      isLoadingOlderHistory
    ) {
      return;
    }

    setIsLoadingOlderHistory(true);

    try {
      const restResponse = await messageControllerGetPrivateConversation({
        path: { user_id: String(selectedPrivateCounterpartId) },
        query: {
          cursor: privateHistoryCursor,
          limit: 50,
        },
      });

      const olderHistorySource = restResponse?.data?.data?.data || [];
      const olderMeta = restResponse?.data?.data?.meta;

      const olderHistory = olderHistorySource
        .map(normalizePrivateHistoryItem)
        .filter((item): item is PrivateHistoryItem => item !== null)
        .sort((a, b) => {
          const aTime = new Date(a.createdAt || 0).getTime();
          const bTime = new Date(b.createdAt || 0).getTime();
          return aTime - bTime;
        });

      let mergedHistory: PrivateHistoryItem[] = privateHistory;

      if (olderHistory.length > 0) {
        mergedHistory = (() => {
          const merged = [...olderHistory, ...privateHistory];
          const unique = new Map<string, PrivateHistoryItem>();

          for (const item of merged) {
            unique.set(item.id, item);
          }

          return Array.from(unique.values()).sort((a, b) => {
            const aTime = new Date(a.createdAt || 0).getTime();
            const bTime = new Date(b.createdAt || 0).getTime();
            return aTime - bTime;
          });
        })();

        setPrivateHistory(mergedHistory);
      }

      setHasMorePrivateHistory(
        olderHistory.length > 0 && Boolean(olderMeta?.has_more),
      );
      setPrivateHistoryCursor(
        olderHistory.length > 0
          ? resolvePrivateHistoryCursor(olderMeta?.next_cursor, mergedHistory)
          : null,
      );
    } catch (error) {
      console.error("Failed to load older private history:", error);
    } finally {
      setIsLoadingOlderHistory(false);
    }
  };

  const handlePickComposerImages = (files: FileList | null) => {
    if (!files?.length) {
      return;
    }

    const nextFiles = Array.from(files).filter((file) =>
      file.type.startsWith("image/"),
    );
    if (!nextFiles.length) {
      return;
    }

    setIsUploadingImages(true);

    void (async () => {
      const originalFiles = nextFiles;
      const compressionResults = await compressImages(nextFiles);

      const validation = validateFiles(
        compressionResults.map((result) => result.file),
        true,
      );
      if (!validation.valid) {
        console.error(validation.error);
        setIsUploadingImages(false);
        return;
      }

      const drafts = compressionResults.map((result, index) => ({
        id:
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random()}`,
        file: result.file,
        originalFile: originalFiles[index],
        previewUrl: URL.createObjectURL(result.file),
      }));

      setComposerImages((current) => [
        ...current,
        ...drafts.map((draft) => ({
          id: draft.id,
          previewUrl: draft.previewUrl,
          uploading: true,
          fileName: draft.file.name,
        })),
      ]);

      try {
        const responses = await Promise.all(
          drafts.map((draft) => uploadControllerUploadFile({
            body: { file: draft.file, scene: "message" },
          })),
        );
        const uploadedItems = responses.flatMap((response) => response.data?.data ?? []);

        setComposerImages((current) =>
          current.flatMap((item) => {
            const draftIndex = drafts.findIndex((draft) => draft.id === item.id);
            if (draftIndex === -1) {
              return [item];
            }

            const uploadedUrl = uploadedItems[draftIndex]?.url;
            if (!uploadedUrl || uploadedUrl.includes("/images/blocked.webp")) {
              URL.revokeObjectURL(item.previewUrl);
              if (uploadedUrl?.includes("/images/blocked.webp")) {
                console.error(
                  "Failed to upload private image: Image was blocked",
                );
              } else {
                console.error(
                  "Failed to upload private image: Missing uploaded file url",
                );
              }
              return [];
            }

            return [
              {
                ...item,
                uploadedUrl,
                uploading: false,
              },
            ];
          }),
        );
      } catch (error) {
        drafts.forEach((draft) => {
          URL.revokeObjectURL(draft.previewUrl);
        });
        setComposerImages((current) =>
          current.filter((item) => !drafts.some((draft) => draft.id === item.id)),
        );
        console.error("Failed to upload private images:", error);
        showToast(getErrorMessage(error, "图片上传失败"));
      } finally {
        setIsUploadingImages(false);
      }
    })();
  };

  const handleRemoveComposerImage = (id: string) => {
    setComposerImages((current) => {
      const target = current.find((item) => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return current.filter((item) => item.id !== id);
    });
  };

  const handleSendPrivateMessage = async (content: string) => {
    const hasContent = hasMeaningfulRichTextContent(content);
    const readyImages = composerImages.filter(
      (item) => !item.uploading && item.uploadedUrl,
    );

    if (
      (!hasContent && readyImages.length === 0) ||
      !selectedPrivateCounterpartId ||
      isSending ||
      isUploadingImages
    ) {
      return;
    }

    setIsSending(true);

    const counterpartId = selectedPrivateCounterpartId;
    const uploadedUrls = readyImages
      .map((item) => item.uploadedUrl)
      .filter((url): url is string => Boolean(url));
    const messageKind = uploadedUrls.length > 0 ? "image" : "text";
    // 图片消息正文可以是空串，但字段得给（后端 content 是必填）
    const textContent = hasContent ? content : "";
    const payload =
      uploadedUrls.length > 0
        ? { url: uploadedUrls[0], urls: uploadedUrls }
        : undefined;
    const pendingId = `pending-${Date.now()}`;

    const pendingMessage: PrivateHistoryItem = {
      id: pendingId,
      senderId: user?.id,
      receiverId: counterpartId,
      content: hasContent ? content : undefined,
      createdAt: new Date().toISOString(),
      isRead: true,
      messageKind,
      payload,
      pending: true,
    };

    setPrivateHistory((prev) => [...prev, pendingMessage]);
    setComposerValue("");
    setComposerImages([]);
    readyImages.forEach((item) => {
      URL.revokeObjectURL(item.previewUrl);
    });

    try {
      // WS 通了走 WS，没通退回 REST —— 两条链路后端都会把消息推给双方
      let sent:
        | PrivateHistorySourceItem
        | MessageSocketListItem
        | null
        | undefined;

      if (messageSocketClient.isConnected) {
        sent = await messageSocketClient.sendPrivateMessage(
          counterpartId,
          textContent,
          messageKind,
          payload,
        );
      } else {
        const response = await messageControllerSendPrivateMessage({
          path: { user_id: counterpartId },
          body: {
            content: textContent,
            message_kind: messageKind,
            payload,
          },
        });
        sent = response?.data?.data;
      }

      const normalized = sent ? normalizePrivateHistoryItem(sent) : null;

      if (!normalized) {
        throw new Error("send private message failed");
      }

      setPrivateHistory((prev) =>
        prev.map((item) => (item.id === pendingId ? normalized : item)),
      );
    } catch (error) {
      // 发不出去就把气泡撤掉，别留一条永远不会落库的假消息
      setPrivateHistory((prev) =>
        prev.filter((item) => item.id !== pendingId),
      );
      showToast(getErrorMessage(error) || copy.sendFailed);
    } finally {
      setIsSending(false);
    }
  };

  const handleRecallPrivateMessage = async (messageId: string) => {
    if (!messageId) {
      return;
    }

    try {
      // 等 ack 再改本地状态：撤回有 2 分钟时限，先改后失败会出现「看着撤了其实没撤」
      await messageSocketClient.recallPrivateMessage(
        messageId,
        copy.recallReasonDefault,
      );

      setPrivateHistory((prev) =>
        prev.map((item) =>
          item.id === messageId
            ? {
                ...item,
                isRecalled: true,
                recalledAt: new Date().toISOString(),
                recallReason: copy.recallReasonDefault,
              }
            : item,
        ),
      );
    } catch (error) {
      showToast(getErrorMessage(error) || copy.recallFailed);
    }
  };

  const requireAuth = () => {
    if (isAuthenticated) {
      return true;
    }

    openLoginDialog();
    return false;
  };

  const handleReportSelectedUser = async (payload: {
    category: "SPAM" | "ABUSE" | "INAPPROPRIATE" | "COPYRIGHT" | "OTHER";
    reason: string;
  }) => {
    if (!selectedPrivateCounterpartId || !requireAuth()) {
      return;
    }

    setReportSubmitting(true);
    try {
      await reportControllerCreate({
        body: {
          type: "USER",
          category: payload.category,
          reason: payload.reason,
          reported_user_id: String(selectedPrivateCounterpartId),
        },
      });
    } catch (error) {
      console.error("Failed to report private user:", error);
      showToast(getErrorMessage(error, "举报失败"));
      throw error;
    } finally {
      setReportSubmitting(false);
    }
  };

  const handleBackToList = () => {
    const nextParams = new URLSearchParams(searchParams.toString());
    if (selectedTab === "all") {
      nextParams.delete("tab");
    } else {
      nextParams.set("tab", selectedTab);
    }

    const nextQuery = nextParams.toString();
    router.replace(nextQuery ? `/message?${nextQuery}` : "/message");
  };

  const handleBlockSelectedUser = async () => {
    if (!selectedPrivateCounterpartId || !requireAuth() || blockSubmitting) {
      return;
    }

    setBlockSubmitting(true);
    try {
      await messageControllerBlockPrivateUser({
        body: {},
        path: { user_id: String(selectedPrivateCounterpartId) },
      });

      useMessageNotificationStore.setState((state) => {
        const filterPrivateMessages = (items: MessageDropdownItem[]) =>
          items.filter((message) => {
            if (message.type !== "private") {
              return true;
            }

            return (
              message.counterpartId !== selectedPrivateCounterpartId
            );
          });

        return {
          centerMessagesByTab: {
            all: filterPrivateMessages(state.centerMessagesByTab.all),
            notification: state.centerMessagesByTab.notification,
            private: filterPrivateMessages(state.centerMessagesByTab.private),
            system: state.centerMessagesByTab.system,
          },
          centerMessages: filterPrivateMessages(state.centerMessages),
          dropdownMessages: filterPrivateMessages(state.dropdownMessages),
          dropdownMessagesByTab: {
            all: filterPrivateMessages(state.dropdownMessagesByTab.all),
            notification: state.dropdownMessagesByTab.notification,
            private: filterPrivateMessages(state.dropdownMessagesByTab.private),
            system: state.dropdownMessagesByTab.system,
          },
        };
      });

      void fetchUnreadCount();
      handleBackToList();
    } catch (error) {
      console.error("Failed to block private user:", error);
      showToast(getErrorMessage(error, "屏蔽失败"));
    } finally {
      setBlockSubmitting(false);
    }
  };

  if (!selectedItem && routeType && routeId) {
    return null;
  }

  return (
    <MessagePrivateDetailRoutePane
      blockSubmitting={blockSubmitting}
      composerValue={composerValue}
      composerImages={composerImages}
      copy={copy}
      detailLoading={detailLoading}
      hasMoreHistory={hasMorePrivateHistory}
      isMobileDetailOpen={isMobileDetailOpen}
      groupedPrivateHistory={groupedPrivateHistory}
      handleRecallPrivateMessage={handleRecallPrivateMessage}
      handleSendPrivateMessage={handleSendPrivateMessage}
      isLoadingOlderHistory={isLoadingOlderHistory}
      isSending={isSending}
      isUploadingImages={isUploadingImages}
      locale={locale}
      markAllAsRead={markAllAsRead}
      onBlockSelectedUser={handleBlockSelectedUser}
      onPickComposerImages={handlePickComposerImages}
      onLoadOlderHistory={handleLoadOlderHistory}
      onRemoveComposerImage={handleRemoveComposerImage}
      onReportSelectedUser={handleReportSelectedUser}
      onBackToList={handleBackToList}
      reportSubmitting={reportSubmitting}
      selectedItem={selectedItem}
      selectedUserStatus={selectedUserStatus}
      selectedTab={selectedTab}
      setComposerValue={setComposerValue}
      tCommon={tCommon}
      tMsg={tMsg}
      tTime={tTime}
      unreadCount={unreadCount}
      userId={user?.id}
    />
  );
}
