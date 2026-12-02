"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Loader2,
  RefreshCw,
  UploadCloud,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTemplates } from "@/context/templates-context";
import {
  detectTemplateFileType,
  parseTemplateFile,
  type ParsedTemplateFile,
} from "@/lib/templates/file-processor";
import { cn, formatFileSize } from "@/lib/utils";
import type { TemplateRecord } from "@/types/template";

interface UpdateTemplateModalProps {
  template: TemplateRecord | null;
  open: boolean;
  onClose: () => void;
  onUpdated?: (updated: TemplateRecord) => void;
}

export function UpdateTemplateModal({
  template,
  open,
  onClose,
  onUpdated,
}: UpdateTemplateModalProps) {
  const { updateTemplate } = useTemplates();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [templateName, setTemplateName] = useState("");
  const [newFile, setNewFile] = useState<File | null>(null);
  const [parsedPreview, setParsedPreview] =
    useState<ParsedTemplateFile | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (open && template) {
      setTemplateName(template.name);
      setNewFile(null);
      setParsedPreview(null);
      setErrorMessage(null);
      setIsDragging(false);
      setIsScanning(false);
      setIsSaving(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }, [open, template]);

  const handleFileSelection = async (file: File | null | undefined) => {
    if (!file) return;
    setErrorMessage(null);

    const detectedType = detectTemplateFileType(file.name);
    if (!detectedType) {
      const msg =
        "Format file tidak didukung. Harap pilih file Microsoft Word (.docx) atau Excel (.xlsx).";
      setErrorMessage(msg);
      setNewFile(null);
      setParsedPreview(null);
      toast.error("Format file tidak didukung", { description: msg });
      return;
    }

    setIsScanning(true);
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseTemplateFile(file.name, buffer);
      setNewFile(file);
      setParsedPreview(parsed);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "File template rusak atau tidak dapat dipindai.";
      setErrorMessage(msg);
      setNewFile(null);
      setParsedPreview(null);
      toast.error("Gagal memindai file template", { description: msg });
    } finally {
      setIsScanning(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    void handleFileSelection(e.dataTransfer.files?.[0]);
  };

  const hasChanges =
    Boolean(template) &&
    (templateName.trim() !== template?.name || Boolean(newFile));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!template) return;
    setErrorMessage(null);

    if (!templateName.trim()) {
      setErrorMessage("Nama template wajib diisi.");
      return;
    }

    setIsSaving(true);
    try {
      const updated = await updateTemplate({
        id: template.id,
        name: templateName.trim(),
        file: newFile,
      });
      onUpdated?.(updated);
      onClose();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal memperbarui template.";
      setErrorMessage(msg);
      toast.error("Gagal memperbarui template", { description: msg });
    } finally {
      setIsSaving(false);
    }
  };

  const currentIsExcel = template?.fileType === "xlsx";
  const newIsExcel = parsedPreview?.fileType === "xlsx";

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen && !isSaving) onClose();
      }}
    >
      <DialogContent className="sm:max-w-[540px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <RefreshCw className="h-4 w-4" />
            </span>
            Perbarui Template
          </DialogTitle>
          <DialogDescription>
            Ganti file{" "}
            <code className="font-mono text-xs text-slate-700">
              {currentIsExcel ? ".xlsx" : ".docx"}
            </code>{" "}
            dengan versi terbaru Anda atau ubah nama template tanpa menghapus riwayatnya.
          </DialogDescription>
        </DialogHeader>

        {template && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Template Name */}
            <div className="space-y-2">
              <Label htmlFor="update-template-name">
                Nama Template <span className="text-red-500">*</span>
              </Label>
              <Input
                id="update-template-name"
                value={templateName}
                onChange={(e) => {
                  setTemplateName(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder="Masukkan nama template..."
                required
                maxLength={120}
              />
            </div>

            {/* Current File Info */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5 text-xs text-slate-600">
              <span className="font-medium text-slate-700">File saat ini:</span>{" "}
              <span className="font-mono">{template.originalFileName}</span>{" "}
              <span className="text-slate-400">
                ({formatFileSize(template.fileSize)} · {template.fields.length}{" "}
                variabel)
              </span>
            </div>

            {/* Replacement File Picker */}
            <div className="space-y-2">
              <Label htmlFor="update-docx-file">
                Ganti File {currentIsExcel ? "Excel (.xlsx)" : "Word (.docx)"}{" "}
                <span className="font-normal text-slate-400">(opsional)</span>
              </Label>

              <input
                ref={fileInputRef}
                id="update-docx-file"
                type="file"
                accept=".docx,.xlsx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="sr-only"
                onChange={(e) => {
                  void handleFileSelection(e.target.files?.[0]);
                }}
              />

              {!newFile ? (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={cn(
                    "flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-6 text-center transition-all cursor-pointer",
                    isDragging
                      ? "border-indigo-500 bg-indigo-50/70"
                      : "border-slate-200 bg-slate-50/60 hover:border-indigo-300 hover:bg-indigo-50/30"
                  )}
                >
                  {isScanning ? (
                    <div className="flex flex-col items-center gap-2">
                      <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
                      <p className="text-sm font-medium text-slate-700">
                        Memindai file template baru...
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-white text-indigo-600 shadow-xs ring-1 ring-slate-200/80">
                        <UploadCloud className="h-5 w-5" />
                      </div>
                      <p className="text-sm font-semibold text-slate-800">
                        Pilih file {currentIsExcel ? ".xlsx" : ".docx"} baru atau tarik ke sini
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Mendukung .docx &amp; .xlsx — biarkan kosong jika hanya mengubah nama
                      </p>
                    </>
                  )}
                </div>
              ) : (
                <div
                  className={cn(
                    "rounded-xl border p-3.5",
                    newIsExcel
                      ? "border-emerald-200/80 bg-emerald-50/40"
                      : "border-indigo-200/80 bg-indigo-50/40"
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={cn(
                          "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white shadow-2xs ring-1",
                          newIsExcel
                            ? "text-emerald-600 ring-emerald-100"
                            : "text-indigo-600 ring-indigo-100"
                        )}
                      >
                        {newIsExcel ? (
                          <FileSpreadsheet className="h-5 w-5" />
                        ) : (
                          <FileText className="h-5 w-5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {newFile.name}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span>{formatFileSize(newFile.size)}</span>
                          {parsedPreview && (
                            <>
                              <span>•</span>
                              <span>
                                {newIsExcel ? "Excel (.xlsx)" : "Word (.docx)"} ·{" "}
                                {parsedPreview.paperSize.label}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => {
                        setNewFile(null);
                        setParsedPreview(null);
                        if (fileInputRef.current)
                          fileInputRef.current.value = "";
                      }}
                      aria-label="Batalkan file baru"
                      className="shrink-0 text-slate-400 hover:text-slate-700"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>

                  {parsedPreview && (
                    <div className="mt-3 border-t border-slate-200/70 pt-2.5">
                      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-800">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        <span>
                          {parsedPreview.fields.length > 0
                            ? `${parsedPreview.fields.length} variabel terdeteksi pada file baru:`
                            : "Belum ada variabel {{...}} terdeteksi di file baru ini."}
                        </span>
                      </div>
                      {parsedPreview.fields.length > 0 && (
                        <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto pr-1">
                          {parsedPreview.fields.map((field) => (
                            <Badge
                              key={field}
                              variant="outline"
                              className="border-indigo-200/80 bg-white font-mono text-[11px] text-indigo-700"
                            >
                              {`{{${field}}}`}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {errorMessage && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{errorMessage}</span>
              </div>
            )}

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={isSaving}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={
                  !templateName.trim() || !hasChanges || isSaving || isScanning
                }
              >
                {isSaving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  "Simpan Perubahan"
                )}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
