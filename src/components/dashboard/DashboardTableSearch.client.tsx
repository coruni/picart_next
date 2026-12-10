"use client";

type DashboardTableSearchProps = {
  children: React.ReactNode;
};

export function DashboardTableSearch({
  children,
}: DashboardTableSearchProps) {
  return <div className="bg-muted/40 px-3 py-3">{children}</div>;
}
