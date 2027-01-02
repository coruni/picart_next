"use client";

import {
  configControllerFindAll,
  configControllerUpdateAll,
  uploadControllerUploadFile,
} from "@/api";
import type { DtoConfigDto } from "@/api/types.gen";
import { ImageWithFallback } from "@/components/shared/ImageWithFallback";
import { Switch } from "@/components/ui/Switch";
import { useImageCompression } from "@/hooks/useImageCompression";
import { cn } from "@/lib";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { revalidateCacheTags } from "@/lib/revalidate-cache";
import { ImagePlus, RefreshCw, Save, Search, X } from "lucide-react";
import { useLocale } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { ConfigItem, ConfigSchema, ConfigValueType } from "./config-schema";
import {
  getConfigDefaultValue,
  getConfigSchemaByKey,
  STARTUP_ONLY_SCHEMAS,
  validateConfigValue,
} from "./config-schema";
import { getDashboardCopy } from "./copy";
import {
  DashboardErrorView,
  DashboardLoadingView,
} from "./DashboardFeedback";
import { DashboardPageFrame } from "./DashboardPageFrame";
import { useDashboardGuard } from "./useDashboardGuard";
import { unwrapList } from "./utils";
import { Button, Input, Select } from "./ui";

type DashboardCopy = ReturnType<typeof getDashboardCopy>;
type ConfigText = DashboardCopy["pages"]["configs"];

const ALL_GROUP_VALUE = "__all__";

// 分组展示顺序，未列出的分组排在最后
const GROUP_ORDER = [
  "site",
  "app",
  "content",
  "audit",
  "membership",
  "payment",
  "favorite",
  "invite",
  "advertisement",
  "commission",
  "seo",
  "theme",
  "user",
  "storage",
  "system",
  "other",
];

const GROUP_RANK = new Map(GROUP_ORDER.map((group, index) => [group, index]));

const TEXTAREA_CLASS =
  "w-full resize-y rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground hover:border-primary focus:border-primary";

// ==================== 字段编辑器 ====================

type EditorProps = {
  schema: ConfigSchema;
  value: string;
  text: ConfigText;
  onChange: (value: string) => void;
  uploading?: boolean;
  onImageUpload?: (file: File) => void;
};

function StringField({ schema, value, onChange }: EditorProps) {
  const ui = schema.ui;
  return (
    <Input
      fullWidth
      aria-label={schema.label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={ui?.placeholder}
      disabled={ui?.disabled}
      readOnly={ui?.readOnly}
      className={cn("h-9", ui?.className)}
    />
  );
}

function UrlField({ schema, value, onChange }: EditorProps) {
  return (
    <Input
      fullWidth
      type="url"
      aria-label={schema.label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={schema.ui?.placeholder || "https://..."}
      className="h-9 font-mono text-xs"
    />
  );
}

function EmailField({ schema, value, onChange }: EditorProps) {
  return (
    <Input
      fullWidth
      type="email"
      aria-label={schema.label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={schema.ui?.placeholder || "example@email.com"}
      className="h-9"
    />
  );
}

function PasswordField({ schema, value, onChange }: EditorProps) {
  return (
    <Input
      fullWidth
      type="password"
      aria-label={schema.label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={schema.ui?.placeholder}
      autoComplete="new-password"
      disabled={schema.ui?.disabled}
      readOnly={schema.ui?.readOnly}
      className="h-9 font-mono text-xs"
    />
  );
}

function NumberField({ schema, value, onChange }: EditorProps) {
  const ui = schema.ui;
  return (
    <div className="flex items-center gap-2">
      <Input
        aria-label={schema.label}
        type="number"
        value={value}
        onChange={(event) => {
          const next = event.target.value;
          if (next === "" || /^-?\d*\.?\d*$/.test(next)) {
            onChange(next);
          }
        }}
        placeholder={ui?.placeholder}
        min={ui?.min}
        max={ui?.max}
        step={ui?.step}
        className="h-9 w-36"
      />
      {ui?.suffix ? (
        <span className="text-xs text-muted-foreground">{ui.suffix}</span>
      ) : null}
    </div>
  );
}

function BooleanField({ schema, value, text, onChange }: EditorProps) {
  const checked = value === "true";
  // 空值代表「未知/未配置」（如由环境变量控制的启动期配置），不能显示成「已关闭」
  const unset = value === "";
  return (
    <div className="flex items-center gap-2.5">
      <Switch
        aria-label={schema.label}
        checked={checked}
        onCheckedChange={(next) => onChange(next ? "true" : "false")}
        disabled={unset || schema.ui?.disabled || schema.ui?.readOnly}
      />
      <span
        className={cn(
          "text-xs",
          unset
            ? "text-muted-foreground"
            : checked
              ? "text-success"
              : "text-muted-foreground",
        )}
      >
        {unset ? text.booleanUnset : checked ? text.booleanOn : text.booleanOff}
      </span>
    </div>
  );
}

function TextField({ schema, value, onChange }: EditorProps) {
  const ui = schema.ui;
  return (
    <textarea
      aria-label={schema.label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={ui?.placeholder}
      rows={Math.min(ui?.rows ?? 3, 8)}
      className={cn(TEXTAREA_CLASS, ui?.className)}
    />
  );
}

function JsonField({ schema, value, text, onChange }: EditorProps) {
  const [isValid, setIsValid] = useState(true);

  const handleChange = (next: string) => {
    onChange(next);
    try {
      JSON.parse(next || "{}");
      setIsValid(true);
    } catch {
      setIsValid(false);
    }
  };

  const handleFormat = () => {
    try {
      onChange(JSON.stringify(JSON.parse(value || "{}"), null, 2));
      setIsValid(true);
    } catch {
      setIsValid(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="relative">
        <textarea
          aria-label={schema.label}
          value={value}
          onChange={(event) => handleChange(event.target.value)}
          placeholder={schema.ui?.placeholder || '{"key": "value"}'}
          rows={Math.min(schema.ui?.rows ?? 6, 10)}
          className={cn(
            TEXTAREA_CLASS,
            "min-h-28 font-mono text-xs",
            !isValid && "",
          )}
        />
        <button
          type="button"
          onClick={handleFormat}
          className="absolute top-2 right-2 bg-background px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:text-primary"
        >
          {text.formatJson}
        </button>
      </div>
      {!isValid ? (
        <p className="text-xs text-danger">{text.invalidJson}</p>
      ) : null}
    </div>
  );
}

function SelectField({ schema, value, onChange }: EditorProps) {
  return (
    <div className="w-full sm:max-w-xs">
      <Select
        value={value}
        onChange={onChange}
        options={schema.ui?.options || []}
        placeholder={schema.ui?.placeholder || "请选择..."}
        disabled={schema.ui?.disabled || schema.ui?.readOnly}
        className="h-9"
      />
    </div>
  );
}

function MultiSelectField({ schema, value, onChange }: EditorProps) {
  const options = schema.ui?.options || [];
  const selected = value ? value.split(",").filter(Boolean) : [];

  const toggle = (option: string) => {
    const next = selected.includes(option)
      ? selected.filter((item) => item !== option)
      : [...selected, option];
    onChange(next.join(","));
  };

  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((option) => {
        const isSelected = selected.includes(option.value);
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={isSelected}
            onClick={() => toggle(option.value)}
            disabled={option.disabled}
            className={cn(
              "px-2.5 py-1 text-xs transition-colors disabled:opacity-50",
              isSelected
                ? "bg-primary text-primary-foreground"
                : "bg-card text-muted-foreground hover:text-primary",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function ColorField({ schema, value, onChange }: EditorProps) {
  const pickerValue = /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#000000";
  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        aria-label={schema.label}
        value={pickerValue}
        onChange={(event) => onChange(event.target.value)}
        className="size-9 shrink-0 cursor-pointer bg-muted p-0.5"
      />
      <Input
        aria-label={`${schema.label} HEX`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="#RRGGBB"
        className="h-9 w-28 font-mono text-xs"
      />
      <span
        aria-hidden="true"
        className="size-9 shrink-0"
        style={{ backgroundColor: pickerValue }}
      />
    </div>
  );
}

function ImageField({
  schema,
  value,
  text,
  onChange,
  uploading,
  onImageUpload,
}: EditorProps) {
  const upload = schema.ui?.upload;
  const inputId = `config-image-${schema.key}`;

  return (
    <div className="flex items-start gap-3">
      <input
        id={inputId}
        type="file"
        accept={upload?.accept || "image/*"}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file && onImageUpload) {
            onImageUpload(file);
          }
        }}
      />

      <div className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted">
        {value ? (
          <ImageWithFallback
            src={value}
            alt={schema.label}
            fill
            sizes="64px"
            className="object-cover"
          />
        ) : (
          <span className="flex size-full items-center justify-center text-muted-foreground">
            <ImagePlus className="size-5" aria-hidden="true" />
          </span>
        )}
      </div>

      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor={inputId}
            className={cn(
              "inline-flex h-8 cursor-pointer items-center px-3 text-xs font-medium text-foreground transition-colors",
              "hover:text-primary",
              uploading && "pointer-events-none opacity-60",
            )}
          >
            {uploading
              ? text.uploading
              : value
                ? text.replaceImage
                : text.uploadImage}
          </label>
          {value ? (
            <button
              type="button"
              onClick={() => onChange("")}
              className="inline-flex h-8 items-center gap-1 px-2 text-xs text-muted-foreground transition-colors hover:text-danger"
            >
              <X className="size-3.5" aria-hidden="true" />
              {text.removeImage}
            </button>
          ) : null}
        </div>
        <p className="truncate text-[11px] text-muted-foreground">
          {value ||
            (upload?.maxSize
              ? text.maxSizeHint.replace("{size}", String(upload.maxSize))
              : "")}
        </p>
      </div>
    </div>
  );
}

function DateField({ schema, value, onChange }: EditorProps) {
  const inputType =
    schema.type === "datetime"
      ? "datetime-local"
      : schema.type === "time"
        ? "time"
        : "date";

  return (
    <Input
      aria-label={schema.label}
      type={inputType}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="h-9 w-full sm:w-52"
    />
  );
}

const EDITOR_COMPONENTS: Record<ConfigValueType, (props: EditorProps) => ReactNode> =
  {
    string: StringField,
    number: NumberField,
    boolean: BooleanField,
    text: TextField,
    json: JsonField,
    select: SelectField,
    multiselect: MultiSelectField,
    image: ImageField,
    file: ImageField,
    color: ColorField,
    date: DateField,
    datetime: DateField,
    time: DateField,
    url: UrlField,
    email: EmailField,
    password: PasswordField,
    jsonArray: JsonField,
  };

// ==================== 配置行 ====================

function ConfigRow({
  schema,
  value,
  modified,
  error,
  text,
  uploading,
  onChange,
  onImageUpload,
}: {
  schema: ConfigSchema;
  value: string;
  modified: boolean;
  error?: string;
  text: ConfigText;
  uploading?: boolean;
  onChange: (value: string) => void;
  onImageUpload?: (file: File) => void;
}) {
  const Editor = EDITOR_COMPONENTS[schema.type] ?? StringField;

  return (
    <div
      className={cn(
        "grid gap-x-5 gap-y-2 px-2 py-3 transition-colors hover:bg-muted/40",
        "md:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] md:items-start",
        modified && "bg-primary/5",
      )}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-medium text-foreground">
            {schema.label}
          </span>
          {modified ? (
            <span className="bg-warning/10 px-1.5 py-0.5 text-[10px] font-medium text-warning">
              {text.modifiedBadge}
            </span>
          ) : null}
          {schema.public ? (
            <span className="bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
              {text.publicBadge}
            </span>
          ) : null}
        </div>
        {schema.description ? (
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {schema.description}
          </p>
        ) : null}
        <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground/80">
          {schema.key}
        </p>
      </div>

      <div className="min-w-0 md:max-w-[48rem]">
        <Editor
          schema={schema}
          value={value}
          text={text}
          uploading={uploading}
          onChange={onChange}
          onImageUpload={onImageUpload}
        />
        {error ? <p className="mt-1 text-xs text-danger">{error}</p> : null}
      </div>
    </div>
  );
}

// ==================== 主页面组件 ====================

export function DashboardConfigsPageV2() {
  const locale = useLocale();
  const copy = getDashboardCopy(locale);
  const text = copy.pages.configs;
  const { ready } = useDashboardGuard();
  const { compressImage } = useImageCompression();

  const groupLabels = text.groupLabels as Record<string, string>;
  const groupDescriptions = text.groupDescriptions as Record<string, string>;

  const [schemas, setSchemas] = useState<ConfigSchema[]>([]);
  const [configs, setConfigs] = useState<ConfigItem[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [activeGroup, setActiveGroup] = useState(ALL_GROUP_VALUE);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  const loadConfigs = useCallback(async () => {
    try {
      const response = await configControllerFindAll();
      const items: ConfigItem[] = unwrapList<
        typeof response,
        DtoConfigDto
      >(response).flatMap((item) => item.id && item.key ? [{
        id: item.id,
        key: item.key,
        value: item.value || "",
        description: item.description || "",
        type: item.type || "string",
        group: item.group || "other",
        public: item.public ?? false,
        createdAt: item.created_at || "",
        updatedAt: item.updated_at || "",
      }] : []);

      // telegram 相关配置不在后台展示
      const filteredItems = items.filter(
        (item) => !item.key.toLowerCase().includes("telegram"),
      );

      const mappedSchemas = filteredItems.map((item) =>
        getConfigSchemaByKey(item),
      );

      // 启动期配置（s3_*）后端不返回，本地补录后一并展示
      const startupSchemas = STARTUP_ONLY_SCHEMAS.filter(
        (schema) => !filteredItems.some((item) => item.key === schema.key),
      );

      setSchemas([...mappedSchemas, ...startupSchemas]);
      setConfigs(filteredItems);

      const initialDrafts: Record<string, string> = {};
      filteredItems.forEach((item) => {
        initialDrafts[item.key] = item.value ?? "";
      });
      startupSchemas.forEach((schema) => {
        initialDrafts[schema.key] = getConfigDefaultValue(schema);
      });
      setDrafts(initialDrafts);
      setError(false);
      setSaveError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (ready) {
      void loadConfigs();
    }
  }, [ready, loadConfigs]);

  // 按分组顺序 + 组内 sort 排序，保证相关配置相邻
  const sortedSchemas = useMemo(() => {
    const rank = (group: string) => GROUP_RANK.get(group) ?? GROUP_ORDER.length;
    return [...schemas].sort((a, b) => {
      const rankDiff = rank(a.group) - rank(b.group);
      if (rankDiff !== 0) return rankDiff;
      return (a.sort ?? 999) - (b.sort ?? 999);
    });
  }, [schemas]);

  const groups = useMemo(() => {
    const groupSet = new Set<string>();
    sortedSchemas.forEach((schema) => groupSet.add(schema.group));
    return Array.from(groupSet);
  }, [sortedSchemas]);

  const visibleSchemas = useMemo(() => {
    const normalizedKeyword = keyword.trim().toLowerCase();
    return sortedSchemas.filter((schema) => {
      const matchesKeyword =
        !normalizedKeyword ||
        schema.key.toLowerCase().includes(normalizedKeyword) ||
        schema.label.toLowerCase().includes(normalizedKeyword) ||
        schema.description?.toLowerCase().includes(normalizedKeyword);
      const matchesGroup =
        activeGroup === ALL_GROUP_VALUE || schema.group === activeGroup;
      return matchesKeyword && matchesGroup;
    });
  }, [sortedSchemas, keyword, activeGroup]);

  // 分区：分组 -> 配置项，顺序沿用 groups
  const sections = useMemo(() => {
    const map = new Map<string, ConfigSchema[]>();
    visibleSchemas.forEach((schema) => {
      const list = map.get(schema.group);
      if (list) {
        list.push(schema);
      } else {
        map.set(schema.group, [schema]);
      }
    });
    return groups
      .filter((group) => map.has(group))
      .map((group) => ({ group, items: map.get(group) as ConfigSchema[] }));
  }, [visibleSchemas, groups]);

  const groupCounts = useMemo(() => {
    const counts: Record<string, number> = { [ALL_GROUP_VALUE]: schemas.length };
    groups.forEach((group) => {
      counts[group] = schemas.filter((schema) => schema.group === group).length;
    });
    return counts;
  }, [schemas, groups]);

  // 修改统计基于全部配置，切换分组后仍能看到并保存未提交的改动
  const modifiedSchemas = useMemo(() => {
    return sortedSchemas.filter((schema) => {
      const currentValue = drafts[schema.key] ?? "";
      const config = configs.find((item) => item.key === schema.key);
      const originalValue = config?.value ?? getConfigDefaultValue(schema);
      return currentValue !== originalValue;
    });
  }, [sortedSchemas, drafts, configs]);

  const hasUnsavedChanges = modifiedSchemas.length > 0;

  const handleValueChange = useCallback((key: string, value: string) => {
    setDrafts((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const handleImageUpload = useCallback(
    async (key: string, file: File) => {
      setUploadingKey(key);
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });

      try {
        const compressedResult = await compressImage(file);

        const { data } = await uploadControllerUploadFile({
          body: { file: compressedResult.file, scene: "other" },
        });

        const uploadedUrl = data?.data?.[0]?.url || "";
        if (!uploadedUrl) {
          throw new Error("upload failed");
        }

        setDrafts((prev) => ({ ...prev, [key]: uploadedUrl }));
      } catch {
        setErrors((prev) => ({ ...prev, [key]: text.uploadFailed }));
      } finally {
        setUploadingKey(null);
      }
    },
    [compressImage, text.uploadFailed],
  );

  const handleBatchSave = useCallback(async () => {
    if (modifiedSchemas.length === 0) return;

    const nextErrors: Record<string, string> = {};
    let hasError = false;

    for (const schema of modifiedSchemas) {
      const result = validateConfigValue(drafts[schema.key] ?? "", schema);
      if (!result.valid) {
        nextErrors[schema.key] = result.message || "验证失败";
        hasError = true;
      }
    }

    if (hasError) {
      setErrors(nextErrors);
      return;
    }

    setIsSaving(true);
    setSaveError(false);

    try {
      const payload = modifiedSchemas
        .map((schema) => {
          const config = configs.find((item) => item.key === schema.key);
          if (!config) return null;
          return {
            id: config.id,
            key: schema.key,
            value: drafts[schema.key] ?? "",
          };
        })
        .filter(Boolean) as { id: string; key: string; value: string }[];

      await configControllerUpdateAll({ body: payload });
      void revalidateCacheTags([CACHE_TAGS.config]);

      await loadConfigs();
    } catch {
      setSaveError(true);
    } finally {
      setIsSaving(false);
    }
  }, [modifiedSchemas, drafts, configs, loadConfigs]);

  if (!ready || loading) {
    return <DashboardLoadingView text={copy.common.loading} />;
  }

  if (error) {
    return (
      <DashboardErrorView
        title={text.loadFailedTitle}
        description={text.loadFailedDescription}
        retryLabel={copy.common.retry}
        onRetry={() => void loadConfigs()}
      />
    );
  }

  const groupFilter = [
    { value: ALL_GROUP_VALUE, label: copy.common.all },
    ...groups.map((group) => ({
      value: group,
      label: groupLabels[group] ?? group,
    })),
  ];

  return (
    <DashboardPageFrame className="flex h-full min-h-0 flex-col">
      {/* 工具栏 */}
      <div className="rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center gap-2.5 px-2 py-2.5">
          <div className="min-w-0">
            <h1 className="text-base font-semibold text-foreground">
              {text.title}
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {text.totalHint.replace("{count}", String(schemas.length))}
              {" · "}
              {text.groupCountHint.replace("{count}", String(groups.length))}
              {hasUnsavedChanges ? (
                <span className="ml-2 text-warning">
                  {text.unsavedHint.replace(
                    "{count}",
                    String(modifiedSchemas.length),
                  )}
                </span>
              ) : null}
            </p>
          </div>

          <div className="ml-auto flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative w-full min-w-0 sm:w-60">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                fullWidth
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                placeholder={text.searchPlaceholder}
                aria-label={text.searchPlaceholder}
                className="h-9 pl-8"
              />
            </div>
            <Button
              variant="outline"
              className="h-9 px-3"
              aria-label={copy.common.refresh}
              title={copy.common.refresh}
              onClick={() => void loadConfigs()}
            >
              <RefreshCw className="size-4" aria-hidden="true" />
            </Button>
            <Button
              variant="primary"
              className="h-9 px-4"
              onClick={() => void handleBatchSave()}
              loading={isSaving}
              disabled={!hasUnsavedChanges}
            >
              <Save className="size-4" aria-hidden="true" />
              {copy.common.save}
            </Button>
          </div>
        </div>

        {/* 分组筛选 */}
        <div className="flex items-center gap-1.5 overflow-x-auto px-2 py-1.5">
          {groupFilter.map((item) => {
            const active = activeGroup === item.value;
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => setActiveGroup(item.value)}
                aria-pressed={active}
                className={cn(
                  "shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
                  active
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {item.label}
                <span className="ml-1 opacity-60">
                  {groupCounts[item.value] ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        {saveError ? (
          <p className="px-2 py-1.5 text-xs text-danger">
            {text.saveFailed}
          </p>
        ) : null}
      </div>

      {/* 配置列表 */}
      <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-border bg-card">
        {sections.length > 0 ? (
          sections.map(({ group, items }) => (
            <section key={group}>
              <header className="sticky top-0 z-10 flex items-baseline justify-between gap-2.5 bg-muted px-2 py-2">
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-foreground">
                    {groupLabels[group] ?? group}
                  </h2>
                  {groupDescriptions[group] ? (
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {groupDescriptions[group]}
                    </p>
                  ) : null}
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {items.length}
                </span>
              </header>

              <div>
                {items.map((schema) => (
                  <ConfigRow
                    key={schema.key}
                    schema={schema}
                    value={drafts[schema.key] ?? getConfigDefaultValue(schema)}
                    modified={modifiedSchemas.some(
                      (item) => item.key === schema.key,
                    )}
                    error={errors[schema.key]}
                    text={text}
                    uploading={uploadingKey === schema.key}
                    onChange={(value) => handleValueChange(schema.key, value)}
                    onImageUpload={(file) => handleImageUpload(schema.key, file)}
                  />
                ))}
              </div>
            </section>
          ))
        ) : (
          <div className="flex min-h-60 items-center justify-center px-4 text-sm text-muted-foreground">
            {text.emptyGroup}
          </div>
        )}
      </div>
    </DashboardPageFrame>
  );
}
