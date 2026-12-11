"use client";

import {
  qqOAuthControllerWebCallback,
  userControllerGithubOAuthCallback,
  wechatOAuthControllerWebCallback,
} from "@/api";
import { useUserStore } from "@/stores";
import type { UserProfile } from "@/types";
import { useEffect, useRef } from "react";

/**
 * 第三方 OAuth 回调页：只做登录授权，不渲染任何页面内容。
 *
 * 统一采用 OAuth2 授权码流程（SPA 模式）：
 * 1. 前端调 /user/oauth/{provider}/web/url 取授权链接，整页跳转到平台
 * 2. 平台授权后回调前端 /oauth/callback?code=&state=，并通过 ?provider= 标明来源
 * 3. 本页静默用 code + state 换本站 token，写入登录态后跳首页
 *
 * 注意：QQ / 微信的 GET 重定向模式（302 回前端带 token）已于 2026-11-28 废弃，
 * 这里使用 POST body 的 SPA 模式换取 token。
 */
type OAuthProvider = "github" | "qq" | "wechat";

const PROVIDERS: OAuthProvider[] = ["github", "qq", "wechat"];

/** 根据 provider 选择对应的 code 换 token 接口 */
function exchangeToken(provider: OAuthProvider, code: string, state: string) {
  const body = { code, state };
  switch (provider) {
    case "qq":
      return qqOAuthControllerWebCallback({ body });
    case "wechat":
      return wechatOAuthControllerWebCallback({ body });
    case "github":
    default:
      return userControllerGithubOAuthCallback({ body });
  }
}

export default function OAuthCallbackPage() {
  const login = useUserStore((state) => state.login);
  const handledRef = useRef(false);

  useEffect(() => {
    // 防止 React StrictMode 下重复执行
    if (handledRef.current) return;
    handledRef.current = true;

    const backHome = () => window.location.replace("/");

    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    const errorParam = params.get("error");
    const providerParam =
      params.get("provider") ||
      (() => {
        try {
          return sessionStorage.getItem("oauth-provider");
        } catch {
          return null;
        }
      })();

    // 未显式带 provider 时按 GitHub 处理，兼容旧的授权跳转链接
    const provider: OAuthProvider = PROVIDERS.includes(
      providerParam as OAuthProvider,
    )
      ? (providerParam as OAuthProvider)
      : "github";

    try {
      sessionStorage.removeItem("oauth-provider");
    } catch {
      // 忽略：清理失败不影响登录
    }

    // 用户拒绝授权或缺少 code，直接回首页
    if (errorParam || !code || !state) {
      backHome();
      return;
    }

    (async () => {
      try {
        const { data } = await exchangeToken(provider, code, state);

        const payload = (
          data as {
            data?: {
              token?: string;
              refreshToken?: string;
              [key: string]: unknown;
            };
          } | undefined
        )?.data;

        if (payload?.token) {
          const { token, refreshToken, ...userData } = payload;
          login(userData as unknown as UserProfile, token, refreshToken || "");
        }
      } catch {
        // 静默失败，回首页后可再次发起登录
      } finally {
        backHome();
      }
    })();
  }, [login]);

  // 无页面内容
  return null;
}
