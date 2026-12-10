"use client";

import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { AlertTriangle } from "lucide-react";
import { Button, DialogContent } from "./ui";

interface DeleteConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  onConfirm: () => void;
  loading?: boolean;
  confirmText?: string;
  cancelText?: string;
}

export function DeleteConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  onConfirm,
  loading = false,
  confirmText = "删除",
  cancelText = "取消",
}: DeleteConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg p-0!">
        <DialogHeader className="mb-0! bg-muted/40 px-6 py-4">
          <DialogTitle className="flex items-center gap-2 text-danger">
            <AlertTriangle className="size-4" />
            {title}
          </DialogTitle>
        </DialogHeader>
        <div className="px-6 py-5">
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        <DialogFooter className="gap-2 px-6 pb-5">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            {cancelText}
          </Button>
          <Button
            variant="danger"
            onClick={onConfirm}
            loading={loading}
          >
            {confirmText}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
