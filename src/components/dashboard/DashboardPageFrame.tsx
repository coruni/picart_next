import { cn } from "@/lib";

type DashboardPageFrameProps = {
  children: React.ReactNode;
  className?: string;
  title?: string;
  description?: string;
  actions?: React.ReactNode;
};

export function DashboardPageFrame({
  children,
  className,
  title,
  description,
  actions,
}: DashboardPageFrameProps) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-[1800px] flex-col gap-4 px-2 py-3 md:px-3",
        className,
      )}
    >
      {(title || description || actions) && (
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            {title && (
              <h1 className="text-xl font-semibold tracking-tight text-foreground">
                {title}
              </h1>
            )}
            {description && (
              <p className="max-w-2xl text-sm text-muted-foreground">
                {description}
              </p>
            )}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className="flex min-h-0 flex-1 flex-col gap-4">{children}</div>
    </div>
  );
}
