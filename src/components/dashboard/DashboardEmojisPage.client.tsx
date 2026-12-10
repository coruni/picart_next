"use client";

import {
  emojiControllerFindAll,
  emojiControllerRemove,
  emojiControllerUpdate,
  emojiControllerUpload,
} from "@/api";
import { DropdownMenu, type MenuItem } from "@/components/shared";
import { ImageWithFallback } from "@/components/shared/ImageWithFallback";
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { Switch } from "@/components/ui/Switch";
import { MoreHorizontal, PencilLine, Plus, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getDashboardCopy } from "./copy";
import { DashboardLoadingView } from "./DashboardFeedback";
import { DashboardPageFrame } from "./DashboardPageFrame";
import { DashboardProTable } from "./DashboardProTable.client";
import type { DashboardTableColumn } from "./DashboardTable";
import { DeleteConfirmDialog } from "./DeleteConfirmDialog";
import { useDashboardGuard } from "./useDashboardGuard";
import { formatDashboardDate } from "./utils";
import { Button, Input, DialogContent } from "./ui";

type EmojiItem = {
  id: string;
  name: string;
  url: string;
  code?: string;
  type: "system" | "user";
  category?: string;
  tags?: string;
  isPublic: boolean;
  width?: number;
  height?: number;
  fileSize?: number;
  mimeType?: string;
  useCount?: number;
  createdAt?: string;
  updatedAt?: string;
};

/** 线上 /emoji 返回的分组项结构（字段已是 camelCase） */
type EmojiGroupItem = {
  id?: string | number;
  name?: string;
  url?: string;
  code?: string;
  type?: string;
  category?: string;
  tags?: string;
  isPublic?: boolean;
  useCount?: number;
  createdAt?: string;
  updatedAt?: string;
};

export function DashboardEmojisPage() {
  const locale = useLocale();
  const copy = getDashboardCopy(locale);
  const t = useTranslations("dashboard");
  const { ready } = useDashboardGuard();
  const [editingItem, setEditingItem] = useState<EmojiItem | null>(null);
  const [creatingItem, setCreatingItem] = useState(false);
  const [deletingItem, setDeletingItem] = useState<EmojiItem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const columns = useMemo<DashboardTableColumn<EmojiItem>[]>(
    () => [
      {
        key: "name",
        header: copy.columns.name,
        dataIndex: "keyword",
        searchPlaceholder: copy.filters.emojiPlaceholder,
        render: (item) => (
          <div className="flex min-w-0 items-center gap-3">
            <div className="relative size-10 shrink-0 overflow-hidden bg-muted">
              {item.url ? (
                <ImageWithFallback
                  src={item.url}
                  alt={item.name}
                  fill
                  className="object-contain p-1"
                />
              ) : null}
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-foreground">
                {item.name}
              </div>
              <div className="text-xs text-muted-foreground">
                {item.code || "-"}
              </div>
            </div>
          </div>
        ),
      },
      {
        key: "type",
        header: copy.columns.type,
        hideInSearch: true,
        render: (item) => (
          <div className="text-sm text-foreground">
            {item.type === "system" ? "系统" : "用户"}
          </div>
        ),
      },
      {
        key: "category",
        header: copy.columns.categoryLabel,
        hideInSearch: true,
        render: (item) => (
          <div className="text-sm text-muted-foreground">
            {item.category || "-"}
          </div>
        ),
      },
      {
        key: "stats",
        header: copy.columns.count,
        hideInSearch: true,
        render: (item) => (
          <div className="text-sm text-muted-foreground">
            {item.useCount || 0}
          </div>
        ),
      },
      {
        key: "isPublic",
        header: copy.columns.status,
        hideInSearch: true,
        render: (item) => (
          <div className="text-sm text-foreground">
            {item.isPublic ? "公开" : "私有"}
          </div>
        ),
      },
      {
        key: "updatedAt",
        header: copy.columns.updatedAt,
        hideInSearch: true,
        render: (item) => (
          <span className="text-sm text-muted-foreground">
            {formatDashboardDate(item.updatedAt)}
          </span>
        ),
      },
      {
        key: "action",
        header: copy.columns.action,
        hideInSearch: true,
        render: (item) => {
          const menuItems: MenuItem[] = [
            {
              label: copy.common.edit,
              icon: <PencilLine size={16} />,
              onClick: () => setEditingItem(item),
            },
            {
              label: copy.common.delete,
              icon: <Trash2 size={16} />,
              className: "text-danger",
              onClick: () => setDeletingItem(item),
            },
          ];

          return (
            <DropdownMenu
              title={copy.columns.action}
              items={menuItems}
              trigger={
                <button
                  type="button"
                  className="inline-flex h-7 w-7 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
                >
                  <MoreHorizontal size={16} />
                </button>
              }
              className="inline-flex"
              menuClassName="top-8"
            />
          );
        },
      },
    ],
    [copy],
  );

  const handleDelete = async () => {
    if (!deletingItem?.id) return;

    setDeleteLoading(true);
    try {
      await emojiControllerRemove({
        path: { id: String(deletingItem.id) },
      });
      setDeletingItem(null);
      setRefreshKey((current) => current + 1);
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleSubmit = async (values: Partial<EmojiItem>) => {
    if (!editingItem?.id) return;

    setSubmitting(true);
    try {
      await emojiControllerUpdate({
        path: { id: String(editingItem.id) },
        body: {
          name: values.name,
          code: values.code,
          category: values.category,
          tags: values.tags,
          is_public: values.isPublic,
        },
      });
      setEditingItem(null);
      setRefreshKey((current) => current + 1);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreate = async (values: {
    name: string;
    code?: string;
    category?: string;
    tags?: string;
    isPublic: boolean;
    file: File;
  }) => {
    setCreateLoading(true);
    try {
      await emojiControllerUpload({
        body: values,
      });
      setCreatingItem(false);
      setRefreshKey((current) => current + 1);
    } finally {
      setCreateLoading(false);
    }
  };

  if (!ready) {
    return <DashboardLoadingView text={copy.common.loading} />;
  }

  return (
    <DashboardPageFrame className="flex h-full min-h-0 flex-col">
      <DashboardProTable
        refreshKey={refreshKey}
        title={copy.pages.emojis.title}
        action={
          <Button
            variant="primary"
            onClick={() => setCreatingItem(true)}
          >
            <Plus size={16} className="mr-1" />
            {copy.common.create}
          </Button>
        }
        columns={columns}
        request={async ({ current, pageSize, keyword }) => {
          const response = await emojiControllerFindAll({
            query: {
              page: current,
              limit: pageSize,
              keyword: typeof keyword === "string" && keyword ? keyword : undefined,
              grouped: false,
            },
          });

          const data = (response as { data?: { data?: unknown } })?.data?.data as
            | { groups?: Array<{ items?: EmojiGroupItem[] }>; total?: number }
            | undefined;
          // 线上返回 { groups: [{ name, count, items }], groupCount, total }
          const groups = data?.groups || [];
          const items: EmojiItem[] = groups
            .flatMap((group) => group.items || [])
            .flatMap((item) =>
              item.id
                ? [
                    {
                      id: String(item.id),
                      name: item.name || "",
                      url: item.url || "",
                      code: item.code || "",
                      type: item.type === "system" ? "system" : "user",
                      category: item.category || "",
                      tags: item.tags || "",
                      isPublic: item.isPublic ?? false,
                      useCount: item.useCount ?? 0,
                      updatedAt: item.updatedAt,
                    },
                  ]
                : [],
            );

          return {
            data: items,
            total: data?.total || items.length,
            totalPages: 1,
          };
        }}
        getRowKey={(item) => item.id}
        emptyText={copy.empty.emojis}
        className="h-full"
      />
      <DeleteConfirmDialog
        open={Boolean(deletingItem)}
        onOpenChange={(open) => {
          if (!open) setDeletingItem(null);
        }}
        title={copy.common.delete}
        description={copy.common.deleteConfirm}
        onConfirm={handleDelete}
        loading={deleteLoading}
        confirmText={copy.common.delete}
        cancelText={copy.common.cancel}
      />
      <EmojiEditDialog
        open={Boolean(editingItem)}
        item={editingItem}
        onOpenChange={setEditingItem}
        onSubmit={handleSubmit}
        loading={submitting}
      />
      <EmojiCreateDialog
        open={creatingItem}
        onOpenChange={setCreatingItem}
        onSubmit={handleCreate}
        loading={createLoading}
      />
    </DashboardPageFrame>
  );
}

function EmojiEditDialog({
  open,
  item,
  onOpenChange,
  onSubmit,
  loading,
}: {
  open: boolean;
  item: EmojiItem | null;
  onOpenChange: (item: EmojiItem | null) => void;
  onSubmit: (values: Partial<EmojiItem>) => Promise<void>;
  loading: boolean;
}) {
  const t = useTranslations("dashboard");
  const copy = getDashboardCopy("zh");
  const [name, setName] = useState(item?.name || "");
  const [code, setCode] = useState(item?.code || "");
  const [category, setCategory] = useState(item?.category || "");
  const [tags, setTags] = useState(item?.tags || "");
  const [isPublic, setIsPublic] = useState(item?.isPublic ?? true);

  // Sync state when item changes
  useEffect(() => {
    setName(item?.name || "");
    setCode(item?.code || "");
    setCategory(item?.category || "");
    setTags(item?.tags || "");
    setIsPublic(item?.isPublic ?? true);
  }, [item]);

  const handleSubmit = useCallback(() => {
    onSubmit({
      name,
      code,
      category,
      tags,
      isPublic,
    });
  }, [name, code, category, tags, isPublic, onSubmit]);

  return (
    <Dialog open={open} onOpenChange={() => onOpenChange(null)}>
      <DialogContent className="max-w-md p-0!">
        <DialogHeader>
          <DialogTitle>{copy.common.edit}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 px-6 py-4">
          {item?.url && (
            <div className="flex items-center justify-center">
              <div className="relative size-20 overflow-hidden bg-muted">
                <ImageWithFallback
                  src={item.url}
                  alt={item.name}
                  fill
                  className="object-contain p-2"
                />
              </div>
            </div>
          )}
          <div className="space-y-2">
            <label className="text-sm font-medium">名称</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="表情名称"
              fullWidth
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">代码</label>
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="表情代码"
              fullWidth
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">分类</label>
            <Input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="分类"
              fullWidth
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">标签</label>
            <Input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="标签（逗号分隔）"
              fullWidth
            />
          </div>
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium">公开</label>
            <Switch checked={isPublic} onCheckedChange={setIsPublic} />
          </div>
        </div>
        <DialogFooter className="px-4 pb-4 gap-4!">
          <Button
            variant="outline"
            onClick={() => onOpenChange(null)}
            disabled={loading}
          >
            取消
          </Button>
          <Button
            variant="primary"
            onClick={handleSubmit}
            loading={loading}
          >
            保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EmojiCreateDialog({
  open,
  onOpenChange,
  onSubmit,
  loading,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: {
    name: string;
    code?: string;
    category?: string;
    tags?: string;
    isPublic: boolean;
    file: File;
  }) => Promise<void>;
  loading: boolean;
}) {
  const copy = getDashboardCopy("zh");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [category, setCategory] = useState("");
  const [tags, setTags] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Reset state when dialog opens/closes
  useEffect(() => {
    if (open) {
      setName("");
      setCode("");
      setCategory("");
      setTags("");
      setIsPublic(true);
      setFile(null);
      setPreviewUrl(null);
    }
  }, [open]);

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const selectedFile = e.target.files?.[0];
      if (selectedFile) {
        setFile(selectedFile);
        const url = URL.createObjectURL(selectedFile);
        setPreviewUrl(url);
      }
    },
    [],
  );

  const handleSubmit = useCallback(() => {
    if (!file || !name) return;
    onSubmit({
      name,
      code,
      category,
      tags,
      isPublic,
      file,
    });
  }, [name, code, category, tags, isPublic, file, onSubmit]);

  // Cleanup preview URL
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  return (
    <Dialog open={open} onOpenChange={() => onOpenChange(false)}>
      <DialogContent className="max-w-md p-0!">
        <DialogHeader>
          <DialogTitle>{copy.common.create}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 px-6 py-4">
          {/* File Upload */}
          <div className="space-y-2">
            <label className="text-sm font-medium">
              表情图片 <span className="text-danger">*</span>
            </label>
            <div className="flex flex-col items-center gap-3">
              {previewUrl ? (
                <div className="relative size-20 overflow-hidden bg-muted">
                  <ImageWithFallback
                    src={previewUrl}
                    alt="Preview"
                    fill
                    className="object-contain p-2"
                  />
                </div>
              ) : (
                <div className="flex size-20 items-center justify-center bg-muted text-muted-foreground">
                  <span className="text-xs">未选择</span>
                </div>
              )}
              <label className="inline-flex cursor-pointer items-center gap-1 px-4 py-1.5 text-sm font-medium text-primary transition-colors hover:bg-primary hover:text-white">
                <span>{file ? "更换图片" : "选择图片"}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFileChange}
                  disabled={loading}
                />
              </label>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">
              名称 <span className="text-danger">*</span>
            </label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="表情名称"
              fullWidth
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">代码</label>
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="表情代码"
              fullWidth
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">分类</label>
            <Input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="分类"
              fullWidth
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">标签</label>
            <Input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="标签（逗号分隔）"
              fullWidth
            />
          </div>
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium">公开</label>
            <Switch checked={isPublic} onCheckedChange={setIsPublic} />
          </div>
        </div>
        <DialogFooter className="gap-4! px-4 pb-4">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            {copy.common.cancel}
          </Button>
          <Button
            variant="primary"
            onClick={handleSubmit}
            loading={loading}
            disabled={!file || !name}
          >
            {copy.common.create}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
