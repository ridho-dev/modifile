"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Loader2,
  Sparkles,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTemplates } from "@/context/templates-context";
import { DEFAULT_GROUP_PERGANTIAN_USER } from "@/lib/storage";
import {
  detectTemplateFileType,
  parseTemplateFile,
  type ParsedTemplateFile,
} from "@/lib/templates/file-processor";
import { cn, formatFileSize } from "@/lib/utils";

function stripOfficeExtension(fileName: string): string {
  return fileName.replace(/\.(docx|xlsx)$/i, "");
}

export function UploadTemplateModal() {
  const {
    isUploadModalOpen,
    uploadDefaultGroupId,
    closeUploadModal,
    uploadTemplate,
  } = useTemplates();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [templateName, setTemplateName] = useState("");
  const [groupId, setGroupId] = useState<string>("none");
  const [parsedPreview, setParsedPreview] =
    useState<ParsedTemplateFile | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const resetState = () => {
    setSelectedFile(null);
    setTemplateName("");
    setGroupId("none");
    setParsedPreview(null);
    setErrorMessage(null);
    setIsDragging(false);
    setIsScanning(false);
    setIsSaving(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  useEffect(() => {
    if (!isUploadModalOpen) {
      resetState();
    } else {
      setGroupId(uploadDefaultGroupId || "none");
    }
  }, [isUploadModalOpen, uploadDefaultGroupId]);

  const handleFileSelection = async (file: File | null | undefined) => {
    if (!file) return;
    setErrorMessage(null);

    const detectedType = detectTemplateFileType(file.name);
    if (!detectedType) {
      const msg =
        "Format file tidak didukung. Harap pilih file Microsoft Word (.docx) atau Excel (.xlsx).";
      setErrorMessage(msg);
      setSelectedFile(null);
      setParsedPreview(null);
      toast.error("Format file tidak didukung", { description: msg });
      return;
    }

    setIsScanning(true);
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseTemplateFile(file.name, buffer);
      setSelectedFile(file);
      setParsedPreview(parsed);
      setTimeout(() => {
        nameInputRef.current?.focus();
      }, 60);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "File template rusak atau tidak dapat dipindai.";
      setErrorMessage(msg);
      setSelectedFile(null);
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
    const droppedFile = e.dataTransfer.files?.[0];
    void handleFileSelection(droppedFile);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!selectedFile) {
      setErrorMessage(
        "Pilih file template Word (.docx) atau Excel (.xlsx) terlebih dahulu."
      );
      return;
    }

    if (!templateName.trim()) {
      setErrorMessage("Nama template wajib diisi sebelum disimpan.");
      nameInputRef.current?.focus();
      return;
    }

    setIsSaving(true);
    try {
      await uploadTemplate({
        name: templateName.trim(),
        file: selectedFile,
        groupId: groupId === "none" ? undefined : groupId,
      });
      resetState();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal menyimpan template.";
      setErrorMessage(msg);
      toast.error("Gagal menyimpan template", { description: msg });
    } finally {
      setIsSaving(false);
    }
  };

  const suggestedName = selectedFile
    ? stripOfficeExtension(selectedFile.name).replace(/[_-]+/g, " ").trim()
    : "";

  const isExcel = parsedPreview?.fileType === "xlsx";

  return (
    <Dialog
      open={isUploadModalOpen}
      onOpenChange={(open) => {
        if (!open && !isSaving) closeUploadModal();
      }}
    >
      <DialogContent className="sm:max-w-[540px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <UploadCloud className="h-4.5 w-4.5" />
            </span>
            Upload Template Baru (.docx / .xlsx)
          </DialogTitle>
          <DialogDescription>
            Unggah file Word (
            <code className="font-mono text-xs text-slate-700">.docx</code>)
            atau Excel (
            <code className="font-mono text-xs text-slate-700">.xlsx</code>)
            yang memiliki placeholder{" "}
            <code className="font-mono text-xs text-indigo-600">
              {"{{variabel}}"}
            </code>
            .
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Dropzone / File Picker */}
          <div className="space-y-2">
            <Label htmlFor="docx-file-upload">
              File Template (.docx / .xlsx){" "}
              <span className="text-red-500">*</span>
            </Label>

            <input
              ref={fileInputRef}
              id="docx-file-upload"
              type="file"
              accept=".docx,.xlsx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              onChange={(e) => {
                void handleFileSelection(e.target.files?.[0]);
              }}
            />

            {!selectedFile ? (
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
                  "flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-7 text-center transition-all cursor-pointer",
                  isDragging
                    ? "border-indigo-500 bg-indigo-50/70"
                    : "border-slate-200 bg-slate-50/70 hover:border-indigo-300 hover:bg-indigo-50/30"
                )}
              >
                {isScanning ? (
                  <div className="flex flex-col items-center gap-2">
                    <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
                    <p className="text-sm font-medium text-slate-700">
                      Memindai variabel dokumen...
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-white text-indigo-600 shadow-xs ring-1 ring-slate-200/80">
                      <UploadCloud className="h-5 w-5" />
                    </div>
                    <p className="text-sm font-semibold text-slate-800">
                      Klik untuk memilih file atau tarik ke sini
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Mendukung Microsoft Word (
                      <code className="font-mono text-[11px] text-slate-700">
                        .docx
                      </code>
                      ) dan Excel (
                      <code className="font-mono text-[11px] text-slate-700">
                        .xlsx
                      </code>
                      )
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div
                className={cn(
                  "rounded-xl border p-3.5",
                  isExcel
                    ? "border-emerald-200/80 bg-emerald-50/40"
                    : "border-indigo-200/80 bg-indigo-50/40"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white shadow-2xs ring-1",
                        isExcel
                          ? "text-emerald-600 ring-emerald-100"
                          : "text-indigo-600 ring-indigo-100"
                      )}
                    >
                      {isExcel ? (
                        <FileSpreadsheet className="h-5 w-5" />
                      ) : (
                        <FileText className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {selectedFile.name}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span>{formatFileSize(selectedFile.size)}</span>
                        {parsedPreview && (
                          <>
                            <span>•</span>
                            <span>
                              {isExcel ? "Excel (.xlsx)" : "Word (.docx)"} ·{" "}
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
                      setSelectedFile(null);
                      setParsedPreview(null);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                    aria-label="Ganti file"
                    className="shrink-0 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>

                {/* Detected Fields Preview */}
                {parsedPreview && (
                  <div className="mt-3 border-t border-slate-200/70 pt-2.5">
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-800">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      <span>
                        {parsedPreview.fields.length > 0
                          ? `${parsedPreview.fields.length} variabel terdeteksi otomatis:`
                          : "Belum ada variabel {{...}} yang terdeteksi di file ini."}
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

          {/* Mandatory Template Name Input */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="template-name-input">
                Nama Template <span className="text-red-500">*</span>
              </Label>
              {suggestedName && templateName.trim() !== suggestedName && (
                <button
                  type="button"
                  onClick={() => setTemplateName(suggestedName)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  Gunakan nama file
                </button>
              )}
            </div>
            <Input
              ref={nameInputRef}
              id="template-name-input"
              placeholder="Contoh: Dokumen Pergantian User, Form User, BAST..."
              value={templateName}
              onChange={(e) => {
                setTemplateName(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              required
              maxLength={120}
            />
          </div>

          {/* Optional Group Selector */}
          <div className="space-y-2">
            <Label htmlFor="template-group-select">
              Grup Template{" "}
              <span className="font-normal text-slate-400">(opsional)</span>
            </Label>
            <Select value={groupId} onValueChange={setGroupId}>
              <SelectTrigger id="template-group-select">
                <SelectValue placeholder="Pilih grup template..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Tanpa Grup (Mandiri)</SelectItem>
                <SelectItem value={DEFAULT_GROUP_PERGANTIAN_USER.id}>
                  {DEFAULT_GROUP_PERGANTIAN_USER.name}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Error Banner */}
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
              onClick={closeUploadModal}
              disabled={isSaving}
            >
              Batal
            </Button>
            <Button
              type="submit"
              disabled={
                !selectedFile || !templateName.trim() || isSaving || isScanning
              }
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Menyimpan...
                </>
              ) : (
                "Simpan Template"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
