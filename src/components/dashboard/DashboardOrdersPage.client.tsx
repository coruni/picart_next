"use client";

import {
  orderControllerCancelOrder,
  orderControllerGetAllOrders,
  orderControllerRequestRefund,
} from "@/api";
import { DropdownMenu, type MenuItem } from "@/components/shared";
import { MoreHorizontal, RotateCcw, XCircle } from "lucide-react";
import { useLocale } from "next-intl";
import { useMemo, useState } from "react";
import { getDashboardCopy } from "./copy";
import { DashboardLoadingView } from "./DashboardFeedback";
import { DashboardPageFrame } from "./DashboardPageFrame";
import { DashboardProTable } from "./DashboardProTable.client";
import { DashboardStatusBadge } from "./DashboardStatusBadge";
import type { DashboardTableColumn } from "./DashboardTable";
import { DeleteConfirmDialog } from "./DeleteConfirmDialog";
import type { DashboardOrderItem } from "./types";
import { useDashboardGuard } from "./useDashboardGuard";
import { formatDashboardDate, unwrapList, unwrapPageMeta } from "./utils";

export function DashboardOrdersPage() {
  const locale = useLocale();
  const copy = getDashboardCopy(locale);
  const { ready } = useDashboardGuard();
  const [refreshKey, setRefreshKey] = useState(0);
  const [actionItem, setActionItem] = useState<DashboardOrderItem | null>(null);
  const [actionType, setActionType] = useState<"cancel" | "refund" | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const statusValueEnum = useMemo(
    () => ({
      "": { text: copy.common.all },
      PENDING: { text: copy.status.PENDING },
      PAID: { text: copy.status.PAID },
      CANCELLED: { text: copy.status.CANCELLED },
      REFUNDED: { text: copy.status.REFUNDED },
    }),
    [copy],
  );

  const columns = useMemo<DashboardTableColumn<DashboardOrderItem>[]>(
    () => [
      {
        key: "orderNo",
        header: copy.columns.orderNo,
        dataIndex: "keyword",
        searchPlaceholder: copy.filters.orderPlaceholder,
        render: (item) => (
          <div className="space-y-1 text-sm text-foreground">
            <div className="font-medium">{item.order_no}</div>
            <div className="text-muted-foreground">
              {formatDashboardDate(item.created_at)}
            </div>
          </div>
        ),
      },
      {
        key: "title",
        header: copy.columns.title,
        hideInSearch: true,
        ellipsis: true,
        ellipsisClassName: "max-w-[360px]",
        getTooltip: (item) => item.title || undefined,
        render: (item) => (
          <div className="space-y-1 text-sm text-foreground">
            <div className="truncate">{item.title}</div>
            <div className="text-muted-foreground">
              {copy.columns.type}: {item.type || "-"}
            </div>
          </div>
        ),
      },
      {
        key: "amount",
        header: copy.columns.amount,
        hideInSearch: true,
        render: (item) => (
          <div className="space-y-1 text-sm text-foreground">
            <div>{item.amount}</div>
            <div className="text-muted-foreground">User #{item.user_id}</div>
          </div>
        ),
      },
      {
        key: "status",
        header: copy.columns.status,
        dataIndex: "status",
        valueType: "select",
        valueEnum: statusValueEnum,
        render: (item) => <DashboardStatusBadge value={item.status} />,
      },
      {
        key: "updatedAt",
        header: copy.columns.updatedAt,
        hideInSearch: true,
        render: (item) => (
          <div className="text-sm text-muted-foreground">
            {formatDashboardDate(item.updated_at)}
          </div>
        ),
      },
      {
        key: "action",
        header: copy.columns.action,
        hideInSearch: true,
        render: (item) => {
          const menuItems: MenuItem[] = [];

          if (item.status === "PENDING") {
            menuItems.push({
              label: "Cancel order",
              icon: <XCircle size={16} />,
              onClick: () => {
                setActionItem(item);
                setActionType("cancel");
              },
            });
          }

          if (item.status === "PAID") {
            menuItems.push({
              label: "Refund",
              icon: <RotateCcw size={16} />,
              onClick: () => {
                setActionItem(item);
                setActionType("refund");
              },
            });
          }

          if (!menuItems.length) {
            return <span className="text-sm text-muted-foreground">-</span>;
          }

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
    [copy, statusValueEnum],
  );

  const handleActionConfirm = async () => {
    if (!actionItem?.id || !actionType) return;

    setActionLoading(true);
    try {
      if (actionType === "cancel") {
        await orderControllerCancelOrder({
          body: {},
          path: { id: String(actionItem.id) },
        });
      } else if (actionType === "refund") {
        await orderControllerRequestRefund({
          path: { id: String(actionItem.id) },
        });
      }
      setActionItem(null);
      setActionType(null);
      setRefreshKey((current) => current + 1);
    } finally {
      setActionLoading(false);
    }
  };

  const actionTitle = actionType === "cancel" ? "Cancel Order" : actionType === "refund" ? "Request Refund" : "";
  const actionDescription = actionType === "cancel"
    ? "Are you sure you want to cancel this order?"
    : actionType === "refund"
      ? "Are you sure you want to request a refund for this order?"
      : "";

  if (!ready) {
    return <DashboardLoadingView text={copy.common.loading} />;
  }

  return (
    <DashboardPageFrame className="flex h-full min-h-0 flex-col">
      <DashboardProTable
        refreshKey={refreshKey}
        title={copy.pages.orders.title}
        columns={columns}
        request={async ({ current, pageSize, keyword, status }) => {
          const keywordValue = typeof keyword === "string" ? keyword : "";
          const statusValue = typeof status === "string" ? status : "";

          const response = await orderControllerGetAllOrders({
            query: {
              page: current,
              limit: pageSize,
              keyword: keywordValue || undefined,
              status: statusValue
                ? (statusValue as "PENDING" | "PAID" | "CANCELLED" | "REFUNDED")
                : undefined,
            },
          });

          return {
            data: unwrapList<typeof response, DashboardOrderItem>(response),
            total: unwrapPageMeta(response).total || 0,
            totalPages: unwrapPageMeta(response).totalPages,
          };
        }}
        getRowKey={(item) => item.id ?? item.order_no ?? ""}
        emptyText={copy.empty.orders}
        className="h-full"
      />
      <DeleteConfirmDialog
        open={Boolean(actionItem)}
        onOpenChange={(open) => {
          if (!open) {
            setActionItem(null);
            setActionType(null);
          }
        }}
        title={actionTitle}
        description={actionDescription}
        onConfirm={handleActionConfirm}
        loading={actionLoading}
        confirmText={actionType === "cancel" ? "Cancel" : "Refund"}
        cancelText={copy.common.cancel}
      />
    </DashboardPageFrame>
  );
}
