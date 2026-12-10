"use client";

import { cn } from "@/lib";
import type { LucideIcon } from "lucide-react";
import { memo } from "react";
import { formatDashboardCount } from "./utils";

type StatItem = {
  key: string;
  label: string;
  value?: number;
  valueNode?: React.ReactNode;
  description?: string;
  icon: LucideIcon;
  trend?: {
    value: number;
    positive: boolean;
  };
};

type DashboardStatCardsProps = {
  items: Array<StatItem>;
  locale?: string;
  gridClassName?: string;
};

const DEFAULT_GRID_CLASS =
  "grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6";

const StatCard = memo(function StatCard({
  item,
  index,
  locale,
}: {
  item: StatItem;
  index: number;
  locale?: string;
}) {
  const Icon = item.icon;
  const displayValue =
    item.valueNode ?? formatDashboardCount(item.value ?? 0, locale);

  return (
    <article
      key={item.key}
      className={cn(
        "group relative flex flex-col justify-between gap-6 bg-card p-4",
        "transition-colors duration-150 hover:bg-muted/40",
        "focus-within:ring-1 focus-within:ring-primary",
      )}
      style={{
        animationDelay: `${index * 50}ms`,
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="truncate text-xs font-medium text-muted-foreground">
          {item.label}
        </p>
        <Icon
          className="size-4 shrink-0 text-muted-foreground/60 transition-colors group-hover:text-primary"
          aria-hidden="true"
        />
      </div>

      <div className="flex items-end justify-between gap-2">
        <p className="text-2xl font-bold leading-none tracking-tight text-foreground tabular-nums">
          {displayValue}
        </p>
        {item.trend && (
          <span
            className={cn(
              "inline-flex shrink-0 items-center px-1.5 py-0.5 text-[10px] font-medium tabular-nums",
              item.trend.positive
                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400"
                : "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-400",
            )}
          >
            {item.trend.positive ? "+" : ""}
            {item.trend.value}%
          </span>
        )}
      </div>

      {item.description ? (
        <p className="line-clamp-1 text-xs text-muted-foreground">
          {item.description}
        </p>
      ) : null}
    </article>
  );
});

export function DashboardStatCards({
  items,
  locale,
  gridClassName = DEFAULT_GRID_CLASS,
}: DashboardStatCardsProps) {
  return (
    <section className={gridClassName}>
      {items.map((item, index) => (
        <StatCard key={item.key} item={item} index={index} locale={locale} />
      ))}
    </section>
  );
}
