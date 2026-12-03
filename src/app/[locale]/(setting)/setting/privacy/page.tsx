"use client";

import { useEffect, useMemo, useState } from "react";

import {
  userControllerGetUserConfig,
  userControllerUpdateUserConfig,
} from "@/api";
import { Switch } from "@/components/ui/Switch";
import { showToast, getErrorMessage } from "@/lib";
import { useUserStore } from "@/stores";
import { useTranslations } from "next-intl";

type PrivacyConfigState = {
  hideFavorites: boolean;
  hideComments: boolean;
  hideCollections: boolean;
  hideFollowers: boolean;
  hideFollowings: boolean;
  hideTags: boolean;
};

const PRIVACY_CONFIG_KEYS: Array<keyof PrivacyConfigState> = [
  "hideFavorites",
  "hideComments",
  "hideCollections",
  "hideFollowers",
  "hideFollowings",
  "hideTags",
];

function SettingItem({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex py-2 gap-4 items-center justify-between">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-muted-foreground">
          {title}
        </div>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

const privacyDtoKeys = {
  hideFavorites: "hide_favorites",
  hideComments: "hide_comments",
  hideCollections: "hide_collections",
  hideFollowers: "hide_followers",
  hideFollowings: "hide_followings",
  hideTags: "hide_tags",
} as const;

function normalizePrivacyConfig(
  data?: import("@/api").DtoUserConfigDto | null,
): PrivacyConfigState {
  return {
    hideFavorites: Boolean(data?.hide_favorites),
    hideComments: Boolean(data?.hide_comments),
    hideCollections: Boolean(data?.hide_collections),
    hideFollowers: Boolean(data?.hide_followers),
    hideFollowings: Boolean(data?.hide_followings),
    hideTags: Boolean(data?.hide_tags),
  };
}

function hasPrivacyConfig(data?: import("@/api").DtoUserConfigDto | null) {
  return PRIVACY_CONFIG_KEYS.some((key) => typeof data?.[privacyDtoKeys[key]] === "boolean");
}

export default function SettingPrivacyPage() {
  const t = useTranslations("privacySettingPage");
  const user = useUserStore((state) => state.user);
  const updateUser = useUserStore((state) => state.updateUser);
  const storeHasPrivacyConfig = useMemo(
    () => hasPrivacyConfig(user?.config as Parameters<typeof hasPrivacyConfig>[0]),
    [user?.config],
  );
  const initialConfig = normalizePrivacyConfig(user?.config as Parameters<typeof normalizePrivacyConfig>[0]);
  const [config, setConfig] = useState<PrivacyConfigState>(initialConfig);
  const [hasLoadedConfig, setHasLoadedConfig] = useState(storeHasPrivacyConfig);
  const [savingKey, setSavingKey] = useState<keyof PrivacyConfigState | null>(
    null,
  );

  useEffect(() => {
    if (storeHasPrivacyConfig) {
      setConfig(normalizePrivacyConfig(user?.config as Parameters<typeof normalizePrivacyConfig>[0]));
      setHasLoadedConfig(true);
      return;
    }

    if (hasLoadedConfig) {
      return;
    }

    const loadConfig = async () => {
      try {
        const response = await userControllerGetUserConfig();
        const nextConfig = normalizePrivacyConfig(
          response.data?.data,
        );

        setConfig(nextConfig);
        setHasLoadedConfig(true);
        // 使用函数式更新避免依赖 user
        const currentUser = useUserStore.getState().user;
        if (currentUser?.config) {
          useUserStore.getState().updateUser({
            config: {
              ...currentUser.config,
              ...response.data?.data,
            },
          });
        }
      } catch (error) {
        console.error("Failed to load privacy config:", error);
      }
    };

    void loadConfig();
    // 只在挂载时运行一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggle = async (
    key: keyof PrivacyConfigState,
    nextValue: boolean,
  ) => {
    const previousValue = config[key];
    const nextConfig = {
      ...config,
      [key]: nextValue,
    };

    setConfig(nextConfig);
    setSavingKey(key);

    try {
      await userControllerUpdateUserConfig({
        body: {
          [privacyDtoKeys[key]]: nextValue,
        },
      });

      setHasLoadedConfig(true);
      if (user?.config) {
        updateUser({
          config: {
            ...user.config,
            [privacyDtoKeys[key]]: nextValue,
          },
        });
      }
    } catch (error) {
      console.error(`Failed to update privacy config for ${key}:`, error);
      showToast(getErrorMessage(error, "设置保存失败"));
      setConfig((prev) => ({
        ...prev,
        [key]: previousValue,
      }));
    } finally {
      setSavingKey(null);
    }
  };

  const items: Array<{ key: keyof PrivacyConfigState; label: string }> = [
    { key: "hideFavorites", label: t("hideFavorites") },
    { key: "hideComments", label: t("hideComments") },
    { key: "hideCollections", label: t("hideCollections") },
    { key: "hideFollowers", label: t("hideFollowers") },
    { key: "hideFollowings", label: t("hideFollowings") },
    { key: "hideTags", label: t("hideTags") },
  ];

  return (
    <div className="px-3">
      {items.map((item) => (
        <SettingItem key={item.key} title={item.label}>
          <div className="flex h-8 items-center justify-end md:justify-start">
            <Switch
              checked={config[item.key]}
              onCheckedChange={(checked) =>
                void handleToggle(item.key, checked)
              }
              loading={savingKey === item.key}
            />
          </div>
        </SettingItem>
      ))}
    </div>
  );
}
