"use client";

/**
 * 后台专用控件外观层：在共享 UI 组件之上统一为「直角 + 无描边 + 填充分层」。
 * 前台页面仍直接使用 @/components/ui 下的原始组件，视觉不受影响。
 */

import { Button as BaseButton, type ButtonProps } from "@/components/ui/Button";
import {
  DialogContent as BaseDialogContent,
  type DialogContentProps,
} from "@/components/ui/Dialog";
import { Input as BaseInput, type InputProps } from "@/components/ui/Input";
import {
  Select as BaseSelect,
  type SelectOption,
} from "@/components/ui/Select";
import { cn } from "@/lib";

const FILLED_SURFACE =
  "rounded-none border-0 bg-muted shadow-none hover:bg-muted/70 focus:ring-1 focus:ring-primary";

export function Button({
  variant = "default",
  className,
  ...props
}: ButtonProps) {
  return (
    <BaseButton
      variant={variant === "outline" ? "ghost" : variant}
      className={cn(
        "rounded-none shadow-none",
        variant === "outline" &&
          "bg-muted text-foreground enabled:hover:bg-foreground/10 enabled:hover:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

export function Input({ className, ...props }: InputProps) {
  return <BaseInput className={cn(FILLED_SURFACE, className)} {...props} />;
}

type SelectProps = {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  dropdownPlacement?: "top" | "bottom";
};

export function Select({ className, ...props }: SelectProps) {
  return <BaseSelect className={cn(FILLED_SURFACE, className)} {...props} />;
}

export function DialogContent({ className, ...props }: DialogContentProps) {
  return (
    <BaseDialogContent
      className={cn("rounded-none border-0 shadow-xl", className)}
      {...props}
    />
  );
}
