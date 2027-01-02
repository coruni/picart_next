"use client";

type DashboardTableSearchProps = {
  children: React.ReactNode;
};

export function DashboardTableSearch({
  children,
}: DashboardTableSearchProps) {
  return <div className="border-b border-border bg-card px-3 py-3">{children}</div>;
}
