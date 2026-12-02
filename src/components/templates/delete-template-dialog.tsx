"use client";

import React, { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { TemplateSummary } from "@/types/template";

interface DeleteTemplateDialogProps {
  template: TemplateSummary | null;
  onClose: () => void;
  onConfirm: (template: TemplateSummary) => Promise<void>;
}

export function DeleteTemplateDialog({
  template,
  onClose,
  onConfirm,
}: DeleteTemplateDialogProps) {
  const [isDeleting, setIsDeleting] = useState(false);

  const handleConfirm = async () => {
    if (!template) return;
    setIsDeleting(true);
    try {
      await onConfirm(template);
      onClose();
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Dialog
      open={Boolean(template)}
      onOpenChange={(open) => {
        if (!open && !isDeleting) onClose();
      }}
    >
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-600">
              <Trash2 className="h-4 w-4" />
            </span>
            Hapus Template?
          </DialogTitle>
          <DialogDescription className="pt-1 leading-relaxed">
            Template{" "}
            <span className="font-semibold text-slate-800">
              &ldquo;{template?.name}&rdquo;
            </span>{" "}
            ({template?.originalFileName}) akan dihapus dari penyimpanan lokal browser. Tindakan ini tidak dapat dibatalkan.
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isDeleting}
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleConfirm}
            disabled={isDeleting}
          >
            {isDeleting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Menghapus...
              </>
            ) : (
              "Ya, Hapus Template"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
