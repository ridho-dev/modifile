"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FileImage,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Loader2,
  RefreshCw,
  Settings2,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  extractSuratWithGemini,
  fetchAiStatus,
  fetchAvailableGeminiModels,
  loadSavedGeminiApiKey,
  loadSavedGeminiModel,
  saveGeminiApiKey,
  saveGeminiModel,
} from "@/lib/ai/client";
import {
  ACCEPTED_SURAT_EXTENSIONS,
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODELS,
  MAX_SURAT_FILES,
  MAX_SURAT_TOTAL_BYTES,
  type ExtractSuratResponse,
  type GeminiModelId,
  type GeminiModelOption,
} from "@/lib/ai/types";
import { cn, formatFileSize } from "@/lib/utils";
import type {
  FieldDescriptor,
  TemplateRecord,
  TemplateSummary,
} from "@/types/template";

interface AiSuratExtractorCardProps {
  template: TemplateRecord;
  groupSiblings: TemplateSummary[];
  activeFields: FieldDescriptor[];
  groupFields: FieldDescriptor[];
  onApplyExtracted: (params: {
    result: ExtractSuratResponse;
    targetKeys: string[];
  }) => void;
}

function getFileIcon(fileName: string) {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".xlsx")) return FileSpreadsheet;
  if (
    lower.endsWith(".jpg") ||
    lower.endsWith(".jpeg") ||
    lower.endsWith(".png") ||
    lower.endsWith(".webp")
  ) {
    return FileImage;
  }
  return FileText;
}

export function AiSuratExtractorCard({
  template,
  groupSiblings,
  activeFields,
  groupFields,
  onApplyExtracted,
}: AiSuratExtractorCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const hasGroup = Boolean(template.groupId && groupSiblings.length > 1);

  const [hasServerKey, setHasServerKey] = useState(false);
  const [savedApiKey, setSavedApiKey] = useState("");
  const [apiKeyDraft, setApiKeyDraft] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [model, setModel] = useState<GeminiModelId>(DEFAULT_GEMINI_MODEL);
  const [availableModels, setAvailableModels] =
    useState<GeminiModelOption[]>(GEMINI_MODELS);
  const [isSyncedFromApi, setIsSyncedFromApi] = useState(false);
  const [isSyncingModels, setIsSyncingModels] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [statusLoaded, setStatusLoaded] = useState(false);

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [targetScope, setTargetScope] = useState<"group" | "active">("group");
  const [isDragging, setIsDragging] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<ExtractSuratResponse | null>(
    null
  );

  const syncModels = useCallback(
    async (keyToUse?: string, showFeedback = false) => {
      setIsSyncingModels(true);
      try {
        const res = await fetchAvailableGeminiModels(keyToUse);
        setAvailableModels(res.models);
        setIsSyncedFromApi(res.syncedFromApi);

        setModel((prevModel) => {
          if (res.models.some((m) => m.id === prevModel)) {
            return prevModel;
          }
          saveGeminiModel(res.defaultModel);
          return res.defaultModel;
        });

        if (showFeedback) {
          if (res.syncedFromApi) {
            toast.success(`${res.models.length} model Gemini aktif disinkronkan`);
          } else {
            toast.info(
              res.note ??
                "Menampilkan daftar model Gemini terbaru bawaan (Desember 2026)."
            );
          }
        }
      } finally {
        setIsSyncingModels(false);
      }
    },
    []
  );

  useEffect(() => {
    const localKey = loadSavedGeminiApiKey();
    const localModel = loadSavedGeminiModel();
    setSavedApiKey(localKey);
    setApiKeyDraft(localKey);
    setModel(localModel);

    fetchAiStatus().then((status) => {
      setHasServerKey(status.hasServerKey);
      if (!localKey.trim() && !status.hasServerKey) {
        setIsSettingsOpen(true);
      } else {
        void syncModels(localKey);
      }
      setStatusLoaded(true);
    });
  }, [syncModels]);

  const scopeIdentifier = template.groupId
    ? `group:${template.groupId}`
    : `tpl:${template.id}`;

  // Reset scope and previous extraction summary when switching to a different group/standalone template
  useEffect(() => {
    setTargetScope(hasGroup ? "group" : "active");
    setLastResult(null);
    setErrorMessage(null);
  }, [hasGroup, scopeIdentifier]);

  const effectiveTargetFields =
    hasGroup && targetScope === "group" ? groupFields : activeFields;

  const hasLocalKey = savedApiKey.trim().length > 0;
  const hasEffectiveKey = hasLocalKey || hasServerKey;

  const handleSaveSettings = () => {
    const trimmed = apiKeyDraft.trim();
    saveGeminiApiKey(trimmed);
    setSavedApiKey(trimmed);
    saveGeminiModel(model);
    setErrorMessage(null);
    if (trimmed) {
      setIsSettingsOpen(false);
      void syncModels(trimmed);
      toast.success("Pengaturan Gemini AI disimpan", {
        description: `API Key disimpan di browser lokal (${model}).`,
      });
    } else if (hasServerKey) {
      setIsSettingsOpen(false);
      void syncModels("");
      toast.info("Menggunakan API Key Gemini dari server (.env.local)");
    } else {
      setAvailableModels(GEMINI_MODELS);
      setIsSyncedFromApi(false);
      toast.info("API Key lokal dihapus");
    }
  };

  const handleClearLocalKey = () => {
    saveGeminiApiKey("");
    setSavedApiKey("");
    setApiKeyDraft("");
    if (!hasServerKey) {
      setAvailableModels(GEMINI_MODELS);
      setIsSyncedFromApi(false);
    }
    toast.info("API Key Gemini lokal telah dihapus");
  };

  const handleModelChange = (nextModel: GeminiModelId) => {
    setModel(nextModel);
    saveGeminiModel(nextModel);
  };

  const addFiles = (incoming: FileList | File[]) => {
    setErrorMessage(null);
    const arr = Array.from(incoming);
    if (arr.length === 0) return;

    const validIncoming: File[] = [];
    for (const f of arr) {
      const lower = f.name.toLowerCase();
      const allowed = ACCEPTED_SURAT_EXTENSIONS.some((ext) =>
        lower.endsWith(ext)
      );
      if (!allowed) {
        setErrorMessage(
          `File "${f.name}" tidak didukung. Gunakan PDF, foto/scan (JPG, PNG, WebP), Word (.docx), atau Excel (.xlsx).`
        );
        return;
      }
      validIncoming.push(f);
    }

    setSelectedFiles((prev) => {
      const merged = [...prev];
      for (const file of validIncoming) {
        const duplicate = merged.some(
          (existing) =>
            existing.name === file.name && existing.size === file.size
        );
        if (!duplicate) {
          merged.push(file);
        }
      }

      if (merged.length > MAX_SURAT_FILES) {
        setErrorMessage(
          `Maksimal ${MAX_SURAT_FILES} file surat masuk dapat dipindai sekaligus.`
        );
        return prev;
      }

      const totalBytes = merged.reduce((sum, f) => sum + f.size, 0);
      if (totalBytes > MAX_SURAT_TOTAL_BYTES) {
        setErrorMessage(
          "Total ukuran file melebihi batas 15 MB. Hapus atau kompres sebagian file."
        );
        return prev;
      }

      return merged;
    });
  };

  const removeFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== index));
    setErrorMessage(null);
  };

  const handleExtract = async () => {
    setErrorMessage(null);

    if (!hasEffectiveKey) {
      setIsSettingsOpen(true);
      setErrorMessage(
        "Masukkan API Key Gemini terlebih dahulu sebelum memindai surat masuk."
      );
      return;
    }

    if (selectedFiles.length === 0) {
      setErrorMessage("Pilih minimal 1 file surat masuk dari daerah terlebih dahulu.");
      return;
    }

    if (effectiveTargetFields.length === 0) {
      setErrorMessage("Template aktif belum memiliki variabel {{...}} untuk diisi.");
      return;
    }

    setIsExtracting(true);
    try {
      const result = await extractSuratWithGemini({
        files: selectedFiles,
        fields: effectiveTargetFields.map((f) => ({
          key: f.key,
          label: f.label,
          type: f.type,
        })),
        apiKey: savedApiKey,
        model,
        contextLabel:
          hasGroup && targetScope === "group" && template.groupName
            ? `Grup ${template.groupName} (${groupSiblings.map((d) => d.name).join(", ")})`
            : template.name,
      });

      setLastResult(result);
      onApplyExtracted({
        result,
        targetKeys: effectiveTargetFields.map((f) => f.key),
      });

      if (result.foundKeys.length > 0) {
        toast.success(
          `AI berhasil mengisi ${result.foundKeys.length} dari ${effectiveTargetFields.length} variabel`,
          {
            description:
              result.missingKeys.length > 0
                ? `${result.missingKeys.length} kolom tidak ditemukan di surat dan dikosongkan.`
                : "Seluruh variabel berhasil terdeteksi dari surat masuk.",
          }
        );
      } else {
        toast.info("Tidak ada data variabel yang cocok di surat masuk", {
          description:
            "Seluruh kolom tetap dikosongkan. Pastikan file surat jelas atau isi manual.",
        });
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Gagal memproses surat masuk dengan Gemini AI.";
      setErrorMessage(msg);
      toast.error("Ekstraksi AI gagal", { description: msg });
    } finally {
      setIsExtracting(false);
    }
  };

  return (
    <Card className="overflow-hidden border-indigo-200/80 bg-gradient-to-br from-indigo-50/50 via-white to-white shadow-[0_1px_3px_rgba(79,70,229,0.06)]">
      <CardContent className="space-y-4 p-4 sm:p-5">
        {/* Header Row */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs shadow-indigo-600/25">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold tracking-tight text-slate-900">
                  Isi Otomatis dari Surat Masuk (Gemini AI)
                </h3>
                {statusLoaded &&
                  (hasEffectiveKey ? (
                    <Badge variant="success" className="text-[10px]">
                      {hasLocalKey ? "Gemini Siap" : "Gemini Siap (Server)"}
                    </Badge>
                  ) : (
                    <Badge variant="warning" className="text-[10px]">
                      Butuh API Key
                    </Badge>
                  ))}
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Upload surat masuk dari daerah (PDF, foto/scan, Word, atau Excel). AI akan mengisi kolom yang ditemukan dan mengosongkan sisanya.
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant={isSettingsOpen || (statusLoaded && !hasEffectiveKey) ? "soft" : "outline"}
            size="sm"
            onClick={() => setIsSettingsOpen((prev) => !prev)}
            className="shrink-0"
          >
            {hasEffectiveKey ? (
              <>
                <Settings2 className="h-3.5 w-3.5" />
                <span>Pengaturan Gemini</span>
              </>
            ) : (
              <>
                <KeyRound className="h-3.5 w-3.5" />
                <span>Atur API Key</span>
              </>
            )}
          </Button>
        </div>

        {/* Inline Gemini API Key & Model Configuration Drawer */}
        {isSettingsOpen && (
          <div className="rounded-xl border border-indigo-200/70 bg-white/95 p-4 shadow-2xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <KeyRound className="h-3.5 w-3.5 text-indigo-600" />
                <span>Konfigurasi Gemini API</span>
              </div>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-700 hover:underline"
              >
                <span>Dapatkan API Key di Google AI Studio</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="space-y-1.5 md:col-span-7">
                <Label
                  htmlFor="gemini-api-key-input"
                  className="text-xs font-medium text-slate-700"
                >
                  Gemini API Key
                </Label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Input
                      id="gemini-api-key-input"
                      type={showApiKey ? "text" : "password"}
                      value={apiKeyDraft}
                      onChange={(e) => setApiKeyDraft(e.target.value)}
                      placeholder={
                        hasServerKey
                          ? "Opsional — server sudah memiliki GEMINI_API_KEY"
                          : "Tempel API Key Gemini (AIza...)"
                      }
                      className="pr-9 font-mono text-xs"
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiKey((v) => !v)}
                      aria-label={
                        showApiKey ? "Sembunyikan API Key" : "Tampilkan API Key"
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showApiKey ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleSaveSettings}
                    className="shrink-0"
                  >
                    Simpan
                  </Button>
                  {hasLocalKey && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleClearLocalKey}
                      className="shrink-0 text-slate-500 hover:text-red-600"
                    >
                      Hapus
                    </Button>
                  )}
                </div>
                <p className="text-[11px] text-slate-400">
                  API Key disimpan lokal di browser ini (atau atur{" "}
                  <code className="font-mono text-slate-500">GEMINI_API_KEY</code>{" "}
                  pada file <code className="font-mono text-slate-500">.env.local</code>).
                </p>
              </div>

              <div className="space-y-1.5 md:col-span-5">
                <div className="flex items-center justify-between gap-2">
                  <Label
                    htmlFor="gemini-model-select"
                    className="text-xs font-medium text-slate-700"
                  >
                    Model Gemini{" "}
                    <span className="font-normal text-slate-400">
                      {isSyncedFromApi ? "(Live API)" : "(Des 2026)"}
                    </span>
                  </Label>
                  {hasEffectiveKey && (
                    <button
                      type="button"
                      onClick={() => void syncModels(apiKeyDraft.trim() || savedApiKey, true)}
                      disabled={isSyncingModels}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-700 disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw
                        className={cn(
                          "h-3 w-3",
                          isSyncingModels && "animate-spin"
                        )}
                      />
                      <span>{isSyncingModels ? "Menyinkronkan..." : "Segarkan"}</span>
                    </button>
                  )}
                </div>
                <select
                  id="gemini-model-select"
                  value={model}
                  onChange={(e) =>
                    handleModelChange(e.target.value as GeminiModelId)
                  }
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 shadow-2xs outline-none transition-colors focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                >
                  {availableModels.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label} ({opt.id})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-400">
                  {availableModels.find((m) => m.id === model)?.description ??
                    `Model aktif: ${model}`}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Upload Dropzone & Controls */}
        <div className="space-y-3">
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files?.length) {
                addFiles(e.dataTransfer.files);
              }
            }}
            className={cn(
              "flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-4 text-center transition-all cursor-pointer sm:flex-row sm:justify-between sm:text-left",
              isDragging
                ? "border-indigo-500 bg-indigo-50/70"
                : "border-slate-200/90 bg-white/80 hover:border-indigo-300 hover:bg-indigo-50/30"
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ACCEPTED_SURAT_EXTENSIONS.join(",")}
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  addFiles(e.target.files);
                }
                e.target.value = "";
              }}
            />

            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <UploadCloud className="h-4.5 w-4.5" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-800">
                  Pilih atau seret file surat masuk daerah ke sini
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Mendukung PDF (termasuk hasil scan), JPG/PNG, Word (.docx), &amp; Excel (.xlsx) • Maks. 5 file (15 MB)
                </p>
              </div>
            </div>

            <span className="inline-flex shrink-0 items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-2xs">
              Pilih File
            </span>
          </div>

          {/* Selected Files List */}
          {selectedFiles.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {selectedFiles.map((file, idx) => {
                const Icon = getFileIcon(file.name);
                return (
                  <div
                    key={`${file.name}-${file.size}-${idx}`}
                    className="inline-flex max-w-full items-center gap-2 rounded-lg border border-indigo-200/80 bg-white px-2.5 py-1.5 text-xs shadow-2xs"
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                    <span
                      className="max-w-[200px] truncate font-medium text-slate-800"
                      title={file.name}
                    >
                      {file.name}
                    </span>
                    <span className="shrink-0 text-[10px] text-slate-400">
                      {formatFileSize(file.size)}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeFile(idx);
                      }}
                      aria-label={`Hapus file ${file.name}`}
                      className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Scope Selector + Extract Action Bar */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            {hasGroup ? (
              <div className="inline-flex items-center rounded-lg border border-slate-200/90 bg-slate-50 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setTargetScope("group")}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer",
                    targetScope === "group"
                      ? "bg-white text-indigo-700 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  )}
                >
                  Seluruh Grup ({groupFields.length} variabel)
                </button>
                <button
                  type="button"
                  onClick={() => setTargetScope("active")}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer",
                    targetScope === "active"
                      ? "bg-white text-indigo-700 shadow-2xs"
                      : "text-slate-500 hover:text-slate-800"
                  )}
                >
                  Dokumen Ini ({activeFields.length} variabel)
                </button>
              </div>
            ) : (
              <span className="text-[11px] text-slate-500">
                Target deteksi: {activeFields.length} variabel pada dokumen aktif
              </span>
            )}

            <Button
              type="button"
              size="sm"
              onClick={handleExtract}
              disabled={
                isExtracting ||
                selectedFiles.length === 0 ||
                effectiveTargetFields.length === 0
              }
              className="shadow-xs shadow-indigo-600/20"
            >
              {isExtracting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Membaca Surat dengan Gemini...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Deteksi &amp; Isi Form dengan AI</span>
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-2.5 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Extraction Result Summary */}
        {lastResult && !errorMessage && (
          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-slate-800">
                    {lastResult.summary}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="success" className="text-[10px]">
                      {lastResult.foundKeys.length} kolom terisi otomatis
                    </Badge>
                    <Badge variant="secondary" className="text-[10px]">
                      {lastResult.missingKeys.length} dikosongkan (tidak ditemukan)
                    </Badge>
                    <span className="font-mono text-[10px] text-slate-400">
                      {lastResult.model}
                    </span>
                  </div>
                  {lastResult.missingKeys.length > 0 && (
                    <div className="pt-0.5">
                      <span className="text-[11px] text-slate-500">
                        Tidak ditemukan di surat:{" "}
                      </span>
                      <span className="inline-flex flex-wrap gap-1 align-middle">
                        {lastResult.missingKeys.map((k) => (
                          <code
                            key={k}
                            className="rounded border border-slate-200/80 bg-white/90 px-1.5 py-0.5 font-mono text-[10px] text-slate-500"
                          >
                            {`{{${k}}}`}
                          </code>
                        ))}
                      </span>
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLastResult(null)}
                aria-label="Tutup ringkasan ekstraksi"
                className="rounded p-1 text-slate-400 hover:bg-white/80 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
