"use client";

import { tagControllerCreate, tagControllerFindAll, tagControllerRemove, tagControllerUpdate } from "@/api";
import { DropdownMenu, type MenuItem } from "@/components/shared";
import { Avatar } from "@/components/ui/Avatar";
import { Link } from "@/i18n/routing";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { revalidateCacheTags } from "@/lib/revalidate-cache";
import { MoreHorizontal, PencilLine, Plus, Trash2 } from "lucide-react";
import { useLocale } from "next-intl";
import { useMemo, useState } from "react";
import { getDashboardCopy } from "./copy";
import { DashboardEditDialog, type DashboardEditField } from "./DashboardEditDialog.client";
import { DashboardLoadingView } from "./DashboardFeedback";
import { DashboardPageFrame } from "./DashboardPageFrame";
import { DashboardProTable } from "./DashboardProTable.client";
import type { DashboardTableColumn } from "./DashboardTable";
import { DeleteConfirmDialog } from "./DeleteConfirmDialog";
import type { DashboardTagItem } from "./types";
import { useDashboardGuard } from "./useDashboardGuard";
import {
  formatDashboardCount,
  formatDashboardDate,
} from "./utils";

export function DashboardTagsPage() {
  const locale = useLocale();
  const copy = getDashboardCopy(locale);
  const { ready } = useDashboardGuard();
  const [editingItem, setEditingItem] = useState<DashboardTagItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<DashboardTagItem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isCreating, setIsCreating] = useState(false);

  const editFields = useMemo<DashboardEditField[]>(
    () => [
      { name: "name", label: copy.columns.name },
      { name: "description", label: copy.columns.description, type: "textarea" },
      {
        name: "avatar",
        label: copy.fields.avatar,
        type: "image",
        imagePreviewClassName: "aspect-square h-auto w-full max-w-52",
        imageObjectFit: "contain",
      },
      {
        name: "background",
        label: copy.fields.background,
        type: "image",
        imagePreviewClassName: "aspect-video h-auto w-full max-w-52",
        imageObjectFit: "cover",
      },
      {
        name: "cover",
        label: copy.fields.cover,
        type: "image",
        imagePreviewClassName: "aspect-video h-auto w-full max-w-52",
        imageObjectFit: "cover",
      },
      { name: "sort", label: copy.columns.sort, type: "number", step: 1 },
    ],
    [copy],
  );

  const columns = useMemo<DashboardTableColumn<DashboardTagItem>[]>(
    () => [
      {
        key: "name",
        header: copy.columns.name,
        dataIndex: "name",
        searchPlaceholder: copy.filters.tagNamePlaceholder,
        render: (item) => (
          <Link href={`/topic/${item.id}`} className="flex min-w-0 items-center gap-3">
            <Avatar url={item.avatar?.origin || item.cover?.origin} className="size-10 shrink-0 rounded-xl" />
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-foreground">
                {item.name}
              </div>
              <div className="truncate text-xs text-muted-foreground">
                {formatDashboardDate(item.created_at)}
              </div>
            </div>
          </Link>
        ),
      },
      {
        key: "description",
        header: copy.columns.description,
        hideInSearch: true,
        ellipsis: true,
        ellipsisClassName: "max-w-[360px]",
        getTooltip: (item) => item.description || undefined,
        render: (item) => (
          <div className="truncate text-sm text-muted-foreground">
            {item.description || "-"}
          </div>
        ),
      },
      {
        key: "count",
        header: copy.columns.count,
        hideInSearch: true,
        render: (item) => (
          <div className="space-y-1 text-sm text-foreground">
            <div>
              {copy.columns.posts}: {formatDashboardCount(item.article_count || 0, locale)}
            </div>
            <div className="text-muted-foreground">
              {copy.columns.followers}: {formatDashboardCount(item.follow_count || 0, locale)}
            </div>
          </div>
        ),
      },
      {
        key: "sort",
        header: copy.columns.sort,
        hideInSearch: true,
        render: (item) => (
          <div className="text-sm text-muted-foreground">{item.sort ?? 0}</div>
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
              className: "text-red-500",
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
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-border/70 text-muted-foreground transition-colors hover:text-foreground"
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
    [copy, locale],
  );

  const handleDelete = async () => {
    if (!deletingItem?.id) return;

    setDeleteLoading(true);
    try {
      await tagControllerRemove({
        path: { id: String(deletingItem.id) },
      });
      void revalidateCacheTags([CACHE_TAGS.tags]);
      setDeletingItem(null);
      setRefreshKey((current) => current + 1);
    } finally {
      setDeleteLoading(false);
    }
  };

  if (!ready) {
    return <DashboardLoadingView text={copy.common.loading} />;
  }

  return (
    <DashboardPageFrame className="flex h-full min-h-0 flex-col">
      <DashboardProTable
        refreshKey={refreshKey}
        title={copy.pages.tags.title}
        action={
          <button
            type="button"
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-sm font-medium text-white transition-colors hover:opacity-90"
            onClick={() => setIsCreating(true)}
          >
            <Plus size={16} />
            {copy.common.create}
          </button>
        }
        columns={columns}
        request={async ({ current, pageSize, name }) => {
          const response = await tagControllerFindAll({
            query: {
              page: current,
              limit: pageSize,
              name: typeof name === "string" && name ? name : undefined,
              sort_by: "latest",
              sort_order: "desc",
            },
          });

          return {
            data: response?.data?.data?.list || [],
            total: response?.data?.data?.meta?.total || 0,
            totalPages: response?.data?.data?.meta?.total_pages || 1,
          };
        }}
        getRowKey={(item) => (item.id ?? 0)}
        emptyText={copy.empty.tags}
        className="h-full"
      />
      <DashboardEditDialog
        open={Boolean(editingItem)}
        title={`${copy.common.edit} · ${copy.pages.tags.title}`}
        fields={editFields}
        initialValues={{
          name: editingItem?.name,
          description: editingItem?.description,
          avatar: editingItem?.avatar?.origin,
          background: editingItem?.background?.origin,
          cover: editingItem?.cover?.origin,
          sort: editingItem?.sort,
        }}
        loading={submitting}
        onOpenChange={(open) => {
          if (!open) {
            setEditingItem(null);
          }
        }}
        onSubmit={async (values) => {
          if (!editingItem) {
            return;
          }

          setSubmitting(true);

          try {
            await tagControllerUpdate({
              path: { id: String(editingItem.id) },
              body: {
                name: values.name as string | undefined,
                description: values.description as string | undefined,
                avatar: values.avatar as string | undefined,
                background: values.background as string | undefined,
                cover: values.cover as string | undefined,
                sort: values.sort as number | undefined,
              },
            });
            void revalidateCacheTags([CACHE_TAGS.tags]);
            setEditingItem(null);
            setRefreshKey((current) => current + 1);
          } finally {
            setSubmitting(false);
          }
        }}
      />
      <DashboardEditDialog
        open={isCreating}
        title={`${copy.common.create} · ${copy.pages.tags.title}`}
        fields={editFields}
        initialValues={{
          name: "",
          description: "",
          avatar: "",
          background: "",
          cover: "",
          sort: 0,
        }}
        loading={submitting}
        onOpenChange={(open) => {
          if (!open) {
            setIsCreating(false);
          }
        }}
        onSubmit={async (values) => {
          setSubmitting(true);

          try {
            await tagControllerCreate({
              body: {
                name: String(values.name || ""),
                description: values.description ? String(values.description) : undefined,
                avatar: values.avatar ? String(values.avatar) : undefined,
                background: values.background ? String(values.background) : undefined,
                cover: values.cover ? String(values.cover) : undefined,
                sort: Number(values.sort) || 0,
              },
            });
            void revalidateCacheTags([CACHE_TAGS.tags]);
            setIsCreating(false);
            setRefreshKey((current) => current + 1);
          } finally {
            setSubmitting(false);
          }
        }}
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
    </DashboardPageFrame>
  );
}
