"use client";

import {
  qqOAuthControllerWebUrl,
  userControllerGetGithubOAuthUrl,
  userControllerLogin,
  userControllerRegisterUser,
  userControllerResetPassword,
  userControllerSendVerificationCode,
  wechatOAuthControllerWebUrl,
} from "@/api";
import loginLogoPng from "@/assets/images/placeholder/loginLogo.png";
import { useForm } from "@/hooks/useForm";
import { Link } from "@/i18n/routing";
import { cn, showToast } from "@/lib";
import { MODAL_IDS } from "@/lib/modal-helpers";
import { useAppStore, useModalStore, useUserStore } from "@/stores";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "../ui/Button";
import { Dialog, DialogContent, DialogOverlay } from "../ui/Dialog";
import { FloatingInput } from "../ui/FloatingInput";
import { Form, FormField } from "../ui/Form";

type LoginFormData = {
  account: string;
  password: string;
};

type RegisterFormData = {
  username: string;
  email?: string;
  password: string;
  confirmPassword: string;
  inviteCode?: string;
  verificationCode?: string;
  agreeTerms: boolean;
};

type ResetPasswordData = {
  email: string;
  password: string;
  confirmPassword: string;
  code: string;
};

function extractApiMessage(error: unknown): string | null {
  if (!error) {
    return null;
  }

  if (typeof error === "string") {
    return error;
  }

  if (typeof error === "object") {
    const maybeMessage = (error as { message?: unknown }).message;
    if (typeof maybeMessage === "string") {
      return maybeMessage;
    }
  }

  return null;
}

/**
 * GitHub 官方 mark 图标（lucide 已移除品牌图标）
 */
function GithubIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.27-.01-1.17-.02-2.12-3.2.7-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.72-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.7 5.39-5.26 5.68.41.36.78 1.06.78 2.14 0 1.55-.01 2.79-.01 3.17 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z" />
    </svg>
  );
}

/**
 * QQ 官方 mark 图标（lucide 已移除品牌图标）
 */
function QqIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12.003 1.5c-3.86 0-6.32 2.77-6.32 6.53 0 .87.05 1.55-.06 2.3-.68 1.9-1.87 3.62-2.5 5.53-.42 1.27-.1 2.06.42 2.2.44.12.86-.35 1.4-1.18.36 1.24 1.09 2.33 2.05 3.06-.86.28-1.44.73-1.44 1.26 0 .86 1.62 1.55 3.62 1.55 1.04 0 1.98-.2 2.65-.53.67.33 1.61.53 2.65.53 2 0 3.62-.69 3.62-1.55 0-.53-.58-.98-1.44-1.26.96-.73 1.69-1.82 2.05-3.06.54.83.96 1.3 1.4 1.18.52-.14.84-.93.42-2.2-.63-1.91-1.82-3.63-2.5-5.53-.11-.75-.06-1.43-.06-2.3 0-3.76-2.46-6.53-6.32-6.53Zm-2.2 8.2c-.66 0-1.2-.72-1.2-1.6s.54-1.6 1.2-1.6 1.2.72 1.2 1.6-.54 1.6-1.2 1.6Zm4.4 0c-.66 0-1.2-.72-1.2-1.6s.54-1.6 1.2-1.6 1.2.72 1.2 1.6-.54 1.6-1.2 1.6Z" />
    </svg>
  );
}

/**
 * 微信官方 mark 图标（lucide 已移除品牌图标）
 */
function WechatIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M9.01 2.5C4.62 2.5 1.06 5.55 1.06 9.31c0 2.12 1.17 3.98 3 5.22l-.75 2.25 2.63-1.31c.93.26 1.93.4 2.97.4h.5a5.6 5.6 0 0 1-.2-1.52c0-3.4 3.13-6.11 7.02-6.11.25 0 .5.01.74.04-.6-3.2-3.73-5.78-7.96-5.78ZM6.7 6.87a1.06 1.06 0 1 1 0 2.12 1.06 1.06 0 0 1 0-2.12Zm4.62 0a1.06 1.06 0 1 1 0 2.12 1.06 1.06 0 0 1 0-2.12Z" />
      <path d="M23.06 14.24c0-3.12-2.97-5.65-6.63-5.65s-6.63 2.53-6.63 5.65 2.97 5.65 6.63 5.65c.85 0 1.67-.14 2.42-.38l2.1 1.06-.6-1.87c1.07-1.03 1.71-2.4 1.71-3.96Zm-8.76-.9a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8Zm4.3 0a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8Z" />
    </svg>
  );
}

// 通用匹配规则：用户名、邮箱、密码、登录账号
const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,20}$/;
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const PASSWORD_REGEX = /^[a-zA-Z0-9!@#$%^&*()_+\-.]{6,20}$/;
const LOGIN_ACCOUNT_REGEX =
  /^(?:[a-zA-Z0-9_]{3,20}|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})$/;

export function UserLoginDialog() {
  const t = useTranslations("login");
  const tReg = useTranslations("register");
  const tReset = useTranslations("resetPassword");
  const tForm = useTranslations("form");
  const tError = useTranslations("response.error");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [mode, setMode] = useState<"login" | "register" | "reset">("login");
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [error, setError] = useState("");

  const loginDialogOpen = useModalStore((state) =>
    state.isOpen(MODAL_IDS.LOGIN),
  );
  const closeModal = useModalStore((state) => state.closeModal);
  const siteConfig = useAppStore((state) => state.siteConfig);
  const loginLogo = typeof siteConfig?.site_logo === "string" && siteConfig.site_logo
    ? siteConfig.site_logo
    : loginLogoPng.src;

  // 使用 selector 获取所需状态方法
  const login = useUserStore((state) => state.login);

  // 是否需要邮箱验证
  const needEmailVerification = typeof siteConfig?.user_email_verification === "boolean"
    && siteConfig.user_email_verification;

  const getLoginErrorMessage = (error: { message: string }) => {
    const message = extractApiMessage(error);

    if (message && message.startsWith("response.error.")) {
      // 取最后一个.的内容
      const msg = error?.message?.split(".").pop();
      return tError(msg!);
    }
    return t("loginFailed");
  };

  // 登录表单
  const loginForm = useForm<LoginFormData>({
    initialValues: {
      account: "",
      password: "",
    },
    validationRules: {
      account: {
        required: tForm("accountRequired"),
        pattern: {
          value: LOGIN_ACCOUNT_REGEX,
          message: tForm("invalidAccount"),
        },
      },
      password: {
        required: tForm("passwordRequired"),
        pattern: {
          value: PASSWORD_REGEX,
          message: tForm("invalidPassword"),
        },
      },
    },
    async onSubmit(values) {
      setIsSubmitting(true);
      setError("");
      try {
        const { data } = await userControllerLogin({
          body: values,
        });
        if (!data?.data?.token) throw new Error(t("loginFailed"));
        const { token, refresh_token, ...userData } = data.data;
        login(userData, token, refresh_token || "");
        window.location.reload();
      } catch (error) {
        const message = getLoginErrorMessage(error as { message: string });
        setError(message!);
      } finally {
        setIsSubmitting(false);
      }
    },
  });

  // 注册表单
  const registerForm = useForm<RegisterFormData>({
    initialValues: {
      username: "",
      email: "",
      password: "",
      confirmPassword: "",
      inviteCode: "",
      verificationCode: "",
      agreeTerms: false,
    },
    validationRules: {
      username: {
        required: tForm("required"),
        pattern: {
          value: USERNAME_REGEX,
          message: tForm("invalidUsername"),
        },
      },
      email: {
        required: tForm("required"),
        pattern: {
          value: EMAIL_REGEX,
          message: tForm("invalidEmail"),
        },
      },
      password: {
        required: tForm("passwordRequired"),
        minLength: {
          value: 6,
          message: tForm("passwordTooShort"),
        },
        pattern: {
          value: PASSWORD_REGEX,
          message: tForm("invalidPassword"),
        },
      },
      confirmPassword: {
        required: tForm("passwordRequired"),
        pattern: {
          value: PASSWORD_REGEX,
          message: tForm("invalidPassword"),
        },
        validate: (value) => {
          const password = registerForm.values?.password;
          if (value && password && value !== password) {
            return tReg("passwordMismatch");
          }
          return true;
        },
      },
      verificationCode: needEmailVerification
        ? {
          required: tForm("required"),
        }
        : undefined,
    },
    async onSubmit(values) {
      setIsSubmitting(true);
      try {
        const { username, email, password, inviteCode, verificationCode } =
          values;

        const { data } = await userControllerRegisterUser({
          body: {
            username,
            email: email || undefined,
            password,
            invite_code: inviteCode || undefined,
            verification_code: needEmailVerification
              ? verificationCode
              : undefined,
          },
        });

        if (data?.data?.token) {
          const {
            token: regToken,
            refresh_token: regRefreshToken,
            ...regUserData
          } = data.data;
          login(
            regUserData,
            regToken,
            regRefreshToken || "",
          );
          window.location.reload();
        }
      } catch (error) {
        // 抛出异常
        const message = getLoginErrorMessage(error as { message: string });
        setError(message);
      } finally {
        setIsSubmitting(false);
      }
    },
  });

  // 重置密码表单
  const resetForm = useForm<ResetPasswordData>({
    initialValues: {
      email: "",
      password: "",
      confirmPassword: "",
      code: "",
    },
    validationRules: {
      email: {
        required: tForm("required"),
        pattern: {
          value: EMAIL_REGEX,
          message: tForm("invalidEmail"),
        },
      },
      password: {
        required: tForm("passwordRequired"),
        minLength: {
          value: 6,
          message: tForm("passwordTooShort"),
        },
        pattern: {
          value: PASSWORD_REGEX,
          message: tForm("invalidPassword"),
        },
      },
      confirmPassword: {
        required: tForm("passwordRequired"),
        pattern: {
          value: PASSWORD_REGEX,
          message: tForm("invalidPassword"),
        },
        validate: (value) => {
          const password = resetForm.values?.password;
          if (value && password && value !== password) {
            return tReset("passwordMismatch");
          }
          return true;
        },
      },
      code: {
        required: tForm("required"),
      },
    },
    async onSubmit(values) {
      setIsSubmitting(true);
      try {
        await userControllerResetPassword({
          body: {
            email: values.email,
            new_password: values.password,
            code: values.code,
          },
        });

        // 重置成功后切回登录模式
        showToast(tReset("resetSuccess"));
        setMode("login");
        resetForm.reset();
      } catch (error) {
        const message = getLoginErrorMessage(error as { message: string });
        setError(message);
      } finally {
        setIsSubmitting(false);
      }
    },
  });

  // 发送验证码
  const handleSendCode = async (email: string) => {
    if (!email) {
      return;
    }

    setIsSendingCode(true);
    try {
      await userControllerSendVerificationCode({
        body: { email, type: "reset_password" },
      });

      // 开始倒计时
      setCountdown(60);
      const timer = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (error) {
      setCountdown(0);
      const message = getLoginErrorMessage(error as { message: string });
      setError(message);
    } finally {
      setIsSendingCode(false);
    }
  };

  const handleDialogClose = (open: boolean) => {
    if (!open) {
      closeModal(MODAL_IDS.LOGIN);
      loginForm.reset();
      registerForm.reset();
      resetForm.reset();
      setIsSubmitting(false);
      setError("");
      setMode("login");
      setCountdown(0);
    }
  };

  const switchToRegister = () => {
    setMode("register");
    loginForm.reset();
    resetForm.reset();
    setIsSubmitting(false);
    setError("");
  };

  const switchToLogin = () => {
    setMode("login");
    registerForm.reset();
    resetForm.reset();
    setIsSubmitting(false);
    setError("");
  };

  const switchToReset = () => {
    setMode("reset");
    loginForm.reset();
    registerForm.reset();
    setIsSubmitting(false);
    setError("");
  };

  // OAuth2 授权码流程：各 provider 统一取授权链接后整页跳转，
  // 平台回调到前端 /oauth/callback?code=&state=，再由回调页换本站 token。
  const oauthProviders = {
    github: {
      fetchUrl: userControllerGetGithubOAuthUrl,
      notConfigured: t("githubNotConfigured"),
    },
    qq: {
      fetchUrl: qqOAuthControllerWebUrl,
      notConfigured: t("qqNotConfigured"),
    },
    wechat: {
      fetchUrl: wechatOAuthControllerWebUrl,
      notConfigured: t("wechatNotConfigured"),
    },
  } as const;

  const handleOAuthLogin = async (provider: keyof typeof oauthProviders) => {
    setIsSubmitting(true);
    setError("");
    try {
      const { fetchUrl, notConfigured } = oauthProviders[provider];
      const { data } = await fetchUrl({ cache: "no-store" });
      const url = data?.data?.url;
      if (!url) {
        setError(notConfigured);
        return;
      }
      // QQ 可能在新标签页回跳，用本次授权的 state 识别来源。
      if (provider === "qq") {
        const state = data?.data?.state || new URL(url).searchParams.get("state");
        try {
          if (state) localStorage.setItem("qq-oauth-state", state);
        } catch {
          // 仍可通过同一标签页的 sessionStorage 识别。
        }
      }
      try {
        sessionStorage.setItem("oauth-provider", provider);
      } catch {
        // 存储不可用时依赖回调参数。
      }
      window.location.href = url;
    } catch (error) {
      const message = getLoginErrorMessage(error as { message: string });
      const { notConfigured } = oauthProviders[provider];
      setError(message ?? notConfigured);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!loginDialogOpen) {
    return null;
  }

  return (
    <Dialog open={loginDialogOpen} onOpenChange={handleDialogClose}>
      <DialogOverlay className="z-499!" />
      <DialogContent className="max-w-110 rounded-2xl max-h-[95vh] bg-card! border border-border! z-500! flex flex-col">
        <div className="-mx-1 flex flex-1 flex-col overflow-y-auto px-1" style={{ scrollbarWidth: "none" }}>
          {/* logo */}
          <div className="mt-2">
            <div
              className="w-50 h-14 mx-auto relative -mt-2 bg-contain bg-center bg-no-repeat"
              style={{ backgroundImage: `url(${loginLogo})` }}
            ></div>
          </div>


          {/* 标题 */}
          <div className="my-5 text-center text-2xl font-semibold">
            <span>
              {mode === "login" && t("title")}
              {mode === "register" && tReg("title")}
              {mode === "reset" && tReset("title")}
            </span>
          </div>

          {/* 登录表单 */}
          {mode === "login" && (
            <>
              <Form
                errors={loginForm.errors}
                onSubmit={loginForm.handleSubmit}
                touched={loginForm.touched}
              >
                <FormField name="account" floating>
                  <FloatingInput
                    className="rounded-lg"
                    label={t("username")}
                    {...loginForm.getFieldProps("account")}
                    fullWidth
                    autoComplete="username"
                  />
                </FormField>
                <FormField name="password" floating>
                  <FloatingInput
                    className="rounded-lg"
                    label={t("password")}
                    type="password"
                    {...loginForm.getFieldProps("password")}
                    fullWidth
                    autoComplete="current-password"
                  />
                </FormField>
                {error && (
                  <p className="text-sm text-red-500 dark:text-red-400">
                    {error}
                  </p>
                )}
                <div className="mt-12">
                  <Button
                    size="lg"
                    type="submit"
                    variant="primary"
                    fullWidth
                    className="rounded-lg"
                    loading={isSubmitting}
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? t("loggingIn") : t("loginButton")}
                  </Button>
                </div>
                <div className="mt-4 flex items-center justify-between text-sm">
                  <button
                    type="button"
                    className="text-primary cursor-pointer hover:opacity-80"
                    onClick={(e) => {
                      e.preventDefault();
                      switchToReset();
                    }}
                  >
                    <span>{t("needHelp")}</span>
                  </button>
                  <button
                    type="button"
                    className="text-primary cursor-pointer hover:opacity-80"
                    onClick={(e) => {
                      e.preventDefault();
                      switchToRegister();
                    }}
                  >
                    <span>{t("registerNow")}</span>
                  </button>
                </div>
              </Form>

              {/* 第三方 OAuth 登录（QQ / 微信 / GitHub） */}
              <div className="mt-5">
                <div className="flex items-center gap-3">
                  <div className="h-px flex-1 bg-border" />
                  <span className="text-xs text-muted-foreground">
                    {t("orLoginWith")}
                  </span>
                  <div className="h-px flex-1 bg-border" />
                </div>
                <div className="mt-4 flex items-center justify-center gap-4">
                  <button
                    type="button"
                    aria-label={t("qqLogin")}
                    title={t("qqLogin")}
                    className="flex size-11 cursor-pointer items-center justify-center rounded-full bg-muted text-foreground/80 transition-colors hover:bg-muted-foreground/20 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                    onClick={() => handleOAuthLogin("qq")}
                    disabled={isSubmitting}
                  >
                    <QqIcon className="size-5" />
                  </button>
                  <button
                    type="button"
                    aria-label={t("wechatLogin")}
                    title={t("wechatLogin")}
                    className="flex size-11 cursor-pointer items-center justify-center rounded-full bg-muted text-foreground/80 transition-colors hover:bg-muted-foreground/20 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                    onClick={() => handleOAuthLogin("wechat")}
                    disabled={isSubmitting}
                  >
                    <WechatIcon className="size-5" />
                  </button>
                  <button
                    type="button"
                    aria-label={t("githubLogin")}
                    title={t("githubLogin")}
                    className="flex size-11 cursor-pointer items-center justify-center rounded-full bg-muted text-foreground/80 transition-colors hover:bg-muted-foreground/20 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                    onClick={() => handleOAuthLogin("github")}
                    disabled={isSubmitting}
                  >
                    <GithubIcon className="size-5" />
                  </button>
                </div>
              </div>
            </>
          )}

          {/* 注册表单 */}
          {mode === "register" && (
            <Form
              errors={registerForm.errors}
              onSubmit={registerForm.handleSubmit}
              touched={registerForm.touched}
            >
              <FormField name="username" floating>
                <FloatingInput
                  className="rounded-lg"
                  label={tReg("username")}
                  {...registerForm.getFieldProps("username")}
                  fullWidth
                />
              </FormField>

              <FormField name="email" floating>
                <FloatingInput
                  className="rounded-lg"
                  label={tReg("email")}
                  type="email"
                  {...registerForm.getFieldProps("email")}
                  fullWidth
                />
              </FormField>

              <FormField name="password" floating>
                <FloatingInput
                  className="rounded-lg"
                  label={tReg("password")}
                  type="password"
                  {...registerForm.getFieldProps("password")}
                  fullWidth
                />
              </FormField>

              <FormField name="confirmPassword" floating>
                <FloatingInput
                  className="rounded-lg"
                  label={tReg("confirmPassword")}
                  type="password"
                  {...registerForm.getFieldProps("confirmPassword")}
                  fullWidth
                />
              </FormField>

              <FormField name="inviteCode" floating>
                <FloatingInput
                  className="rounded-lg"
                  label={`${tReg("inviteCode")} (${tReg("optional")})`}
                  {...registerForm.getFieldProps("inviteCode")}
                  fullWidth
                />
              </FormField>

              {needEmailVerification && (
                <FormField name="verificationCode" floating>
                  <div className="flex gap-2 items-start">
                    <div className="flex-1">
                      <FloatingInput
                        className="rounded-lg"
                        label={tReg("verificationCode")}
                        {...registerForm.getFieldProps("verificationCode")}
                        fullWidth
                      />
                    </div>
                    <Button
                      type="button"
                      size="lg"
                      variant="outline"
                      className="shrink-0 min-w-24"
                      onClick={() =>
                        handleSendCode(registerForm.values.email || "")
                      }
                      disabled={
                        !registerForm.values.email ||
                        isSendingCode ||
                        countdown > 0
                      }
                      loading={isSendingCode}
                    >
                      {countdown > 0 ? `${countdown}s` : tReg("sendCode")}
                    </Button>
                  </div>
                </FormField>
              )}

              {error && (
                <p className="text-sm text-red-500 dark:text-red-400">
                  {error}
                </p>
              )}

              {/* 隐私协议和服务条款 */}
              <button
                type="button"
                className="group flex w-full cursor-pointer items-center gap-2 text-xs text-muted-foreground px-2 text-left"
                onClick={() =>
                  registerForm.setFieldValues({
                    agreeTerms: !registerForm.values.agreeTerms,
                  })
                }
              >
                <div
                  className={cn(
                    "relative flex size-4 shrink-0 items-center justify-center rounded-full border-2 box-border border-gray-400 transition-colors dark:border-gray-600",
                    "group-hover:border-primary",
                    registerForm.values.agreeTerms && "border-primary",
                  )}
                >
                  <span
                    className={cn(
                      "size-2 rounded-full bg-primary opacity-0 transition-opacity",
                      registerForm.values.agreeTerms && "opacity-100",
                    )}
                  />
                </div>
                <label className="cursor-pointer">
                  {tReg("agreePrefix")}
                  <Link
                    href="/service/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline mx-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {tReg("privacyPolicy")}
                  </Link>
                  {tReg("andSeparator")}
                  <Link
                    href="/service/terms"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline mx-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {tReg("termsOfService")}
                  </Link>
                </label>
              </button>

              <div className="mt-12">
                <Button
                  size="lg"
                  type="submit"
                  variant="primary"
                  fullWidth
                  className="rounded-lg"
                  loading={isSubmitting}
                  disabled={isSubmitting || !registerForm.values.agreeTerms}
                >
                  {isSubmitting ? tReg("registering") : tReg("registerButton")}
                </Button>
              </div>

              <div className="mt-4 flex items-center justify-center text-sm">
                <span className="text-muted-foreground">
                  {tReg("alreadyHaveAccount")}
                </span>
                <button
                  type="button"
                  className="ml-2 text-primary cursor-pointer hover:opacity-80"
                  onClick={(e) => {
                    e.preventDefault();
                    switchToLogin();
                  }}
                >
                  {tReg("backToLogin")}
                </button>
              </div>
            </Form>
          )}

          {/* 重置密码表单 */}
          {mode === "reset" && (
            <Form
              errors={resetForm.errors}
              onSubmit={resetForm.handleSubmit}
              touched={resetForm.touched}
            >
              <FormField name="email" floating>
                <FloatingInput
                  className="rounded-lg"
                  label={tReset("email")}
                  type="email"
                  {...resetForm.getFieldProps("email")}
                  fullWidth
                />
              </FormField>

              <FormField name="code" floating>
                <div className="flex gap-2 items-start">
                  <div className="flex-1">
                    <FloatingInput
                      className="rounded-lg"
                      label={tReset("verificationCode")}
                      {...resetForm.getFieldProps("code")}
                      fullWidth
                    />
                  </div>
                  <Button
                    type="button"
                    size="lg"
                    variant="outline"
                    className="shrink-0 min-w-24"
                    onClick={() => handleSendCode(resetForm.values.email)}
                    disabled={
                      !resetForm.values.email || isSendingCode || countdown > 0
                    }
                    loading={isSendingCode}
                  >
                    {countdown > 0 ? `${countdown}s` : tReset("sendCode")}
                  </Button>
                </div>
              </FormField>

              <FormField name="password" floating>
                <FloatingInput
                  className="rounded-lg"
                  label={tReset("newPassword")}
                  type="password"
                  {...resetForm.getFieldProps("password")}
                  fullWidth
                />
              </FormField>

              <FormField name="confirmPassword" floating>
                <FloatingInput
                  className="rounded-lg"
                  label={tReset("confirmPassword")}
                  type="password"
                  {...resetForm.getFieldProps("confirmPassword")}
                  fullWidth
                />
              </FormField>

              <div className="mt-12">
                <Button
                  size="lg"
                  type="submit"
                  variant="primary"
                  fullWidth
                  className="rounded-lg"
                  loading={isSubmitting}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? tReset("resetting") : tReset("resetButton")}
                </Button>
              </div>

              <div className="mt-4 flex items-center justify-center text-sm">
                <button
                  type="button"
                  className="text-primary cursor-pointer hover:opacity-80"
                  onClick={(e) => {
                    e.preventDefault();
                    switchToLogin();
                  }}
                >
                  {tReset("backToLogin")}
                </button>
              </div>
            </Form>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
