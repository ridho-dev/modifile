"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  FilePlus2,
  Files,
  Loader2,
  Paperclip,
  Plus,
  Trash2,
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
import {
  validateAndLoadPdfFile,
  type LoadedPdfFileResult,
} from "@/lib/pdf/pdf-engine";
import { disposePdfJsDocument } from "@/lib/pdf/pdfjs-service";
import {
  formatPageIndicesCompact,
  formatPaperDimensionsLabel,
  parsePageSelectionList,
} from "@/lib/pdf/range-parser";
import {
  PAPER_PRESETS,
  type PaperPresetId,
  type PdfAttachmentItem,
  type SourcePdfDocument,
  type WorkspacePage,
} from "@/lib/pdf/types";
import { cn, formatFileSize, generateId } from "@/lib/utils";

export type InsertModalTab = "blank" | "pdf" | "attachment";
type InsertPosition = "before" | "after" | "start" | "end";

interface InsertPdfModalProps {
  open: boolean;
  initialTab: InsertModalTab;
  pages: WorkspacePage[];
  defaultReferencePageNumber: number; // 1-based
  nextColorIndex: number;
  attachments: PdfAttachmentItem[];
  onClose: () => void;
  onInsertBlankPages: (params: {
    insertIndex: number;
    count: number;
    width: number;
    height: number;
    paperLabel: string;
  }) => void;
  onInsertExternalPdfPages: (params: {
    sourceDoc: SourcePdfDocument;
    pagesToInsert: WorkspacePage[];
    insertIndex: number;
    existingAttachments: PdfAttachmentItem[];
  }) => void;
  onAddAttachments: (items: PdfAttachmentItem[]) => void;
  onRemoveAttachment: (attachmentId: string) => void;
}

export function InsertPdfModal({
  open,
  initialTab,
  pages,
  defaultReferencePageNumber,
  nextColorIndex,
  attachments,
  onClose,
  onInsertBlankPages,
  onInsertExternalPdfPages,
  onAddAttachments,
  onRemoveAttachment,
}: InsertPdfModalProps) {
  const [tab, setTab] = useState<InsertModalTab>(initialTab);

  // Position state shared across Blank & External PDF tabs
  const [position, setPosition] = useState<InsertPosition>("after");
  const [targetPageNum, setTargetPageNum] = useState<number>(1);

  // Blank page options
  const [blankCount, setBlankCount] = useState("1");
  const [paperPreset, setPaperPreset] = useState<PaperPresetId>("match");
  const [orientation, setOrientation] = useState<"portrait" | "landscape">(
    "portrait"
  );

  // External PDF options
  const externalPdfInputRef = useRef<HTMLInputElement | null>(null);
  const [externalPdf, setExternalPdf] = useState<LoadedPdfFileResult | null>(
    null
  );
  const [externalPdfLoading, setExternalPdfLoading] = useState(false);
  const [externalPdfError, setExternalPdfError] = useState<string | null>(null);
  const [externalPageMode, setExternalPageMode] = useState<"all" | "custom">(
    "all"
  );
  const [externalRangeInput, setExternalRangeInput] = useState("");
  const [externalSelectedSet, setExternalSelectedSet] = useState<Set<number>>(
    new Set()
  );
  const [isDraggingExternal, setIsDraggingExternal] = useState(false);

  // Attachment options
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);
  const [attachmentDesc, setAttachmentDesc] = useState("");
  const [isAddingAttachment, setIsAddingAttachment] = useState(false);
  const [isDraggingAttachment, setIsDraggingAttachment] = useState(false);

  const committedExternalRef = useRef(false);

  const cleanupUncommittedExternal = (loaded: LoadedPdfFileResult | null) => {
    if (loaded && !committedExternalRef.current) {
      void disposePdfJsDocument(loaded.sourceDoc.id);
    }
  };

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      const clampedTarget = Math.min(
        Math.max(1, defaultReferencePageNumber),
        Math.max(1, pages.length)
      );
      setTargetPageNum(clampedTarget);
      setPosition(pages.length === 0 ? "end" : "after");
      setBlankCount("1");
      setPaperPreset("match");
      setOrientation("portrait");
      setExternalPdfError(null);
      setExternalPageMode("all");
      setExternalRangeInput("");
      setExternalSelectedSet(new Set());
      setAttachmentDesc("");
      committedExternalRef.current = false;
    } else {
      cleanupUncommittedExternal(externalPdf);
      setExternalPdf(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTab, defaultReferencePageNumber]);

  const referencePage = useMemo(() => {
    if (pages.length === 0) return null;
    if (position === "start") return pages[0];
    if (position === "end") return pages[pages.length - 1];
    const idx = Math.min(Math.max(0, targetPageNum - 1), pages.length - 1);
    return pages[idx];
  }, [pages, position, targetPageNum]);

  const computeInsertIndex = (): number => {
    if (pages.length === 0 || position === "end") return pages.length;
    if (position === "start") return 0;
    const clampedIdx = Math.min(
      Math.max(0, targetPageNum - 1),
      pages.length - 1
    );
    return position === "before" ? clampedIdx : clampedIdx + 1;
  };

  const blankDimensions = useMemo(() => {
    if (paperPreset === "match") {
      if (referencePage) {
        const isRefRotated =
          referencePage.rotation === 90 || referencePage.rotation === 270;
        const w = isRefRotated ? referencePage.height : referencePage.width;
        const h = isRefRotated ? referencePage.width : referencePage.height;
        return {
          width: w,
          height: h,
          label: formatPaperDimensionsLabel(w, h),
        };
      }
      return {
        width: PAPER_PRESETS.a4.width,
        height: PAPER_PRESETS.a4.height,
        label: "A4",
      };
    }

    const preset = PAPER_PRESETS[paperPreset];
    const w = orientation === "landscape" ? preset.height : preset.width;
    const h = orientation === "landscape" ? preset.width : preset.height;
    return {
      width: w,
      height: h,
      label: formatPaperDimensionsLabel(w, h),
    };
  }, [paperPreset, referencePage, orientation]);

  const parsedBlankCount = Number(blankCount);
  const blankCountError =
    !Number.isInteger(parsedBlankCount) ||
    parsedBlankCount < 1 ||
    parsedBlankCount > 20
      ? "Jumlah halaman kosong harus antara 1 sampai 20."
      : null;

  const handleLoadExternalPdf = async (file: File | null | undefined) => {
    if (!file) return;
    setExternalPdfError(null);
    setExternalPdfLoading(true);

    // Clean previous uncommitted external PDF
    cleanupUncommittedExternal(externalPdf);
    setExternalPdf(null);

    try {
      const loaded = await validateAndLoadPdfFile(file, nextColorIndex);
      setExternalPdf(loaded);
      const allIndices = loaded.pages.map((_, idx) => idx);
      setExternalSelectedSet(new Set(allIndices));
      setExternalRangeInput(
        loaded.pages.length === 1 ? "1" : `1-${loaded.pages.length}`
      );
      setExternalPageMode("all");
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Gagal membaca file PDF tambahan.";
      setExternalPdfError(msg);
      toast.error("Gagal memuat PDF tambahan", { description: msg });
    } finally {
      setExternalPdfLoading(false);
    }
  };

  // Validate custom page selection for external PDF
  const externalSelectionResult = useMemo(() => {
    if (!externalPdf) {
      return { indices: [] as number[], error: null as string | null };
    }
    if (externalPageMode === "all") {
      return {
        indices: externalPdf.pages.map((_, idx) => idx),
        error: null,
      };
    }
    return parsePageSelectionList(externalRangeInput, externalPdf.pages.length);
  }, [externalPdf, externalPageMode, externalRangeInput]);

  const toggleExternalPageChip = (idx: number) => {
    const next = new Set(externalSelectedSet);
    if (next.has(idx)) next.delete(idx);
    else next.add(idx);
    setExternalSelectedSet(next);
    const compact = formatPageIndicesCompact(Array.from(next));
    setExternalRangeInput(compact);
  };

  const handleRangeTextChange = (val: string) => {
    setExternalRangeInput(val);
    if (!externalPdf) return;
    const parsed = parsePageSelectionList(val, externalPdf.pages.length);
    if (!parsed.error) {
      setExternalSelectedSet(new Set(parsed.indices));
    }
  };

  const handleAttachmentFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setIsAddingAttachment(true);
    try {
      const created: PdfAttachmentItem[] = [];
      for (const f of files) {
        if (f.size === 0) {
          toast.warning(`File "${f.name}" dilewati karena berukuran 0 byte.`);
          continue;
        }
        const buffer = await f.arrayBuffer();
        created.push({
          id: generateId(),
          fileName: f.name,
          mimeType: f.type || "application/octet-stream",
          size: f.size,
          bytes: new Uint8Array(buffer),
          description: attachmentDesc.trim() || undefined,
          addedAt: Date.now(),
        });
      }

      if (created.length > 0) {
        onAddAttachments(created);
        setAttachmentDesc("");
        toast.success(
          `${created.length} lampiran ditambahkan ke dokumen PDF`,
          {
            description:
              "Lampiran akan disematkan otomatis saat Anda mengekspor PDF akhir.",
          }
        );
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Gagal membaca file lampiran.";
      toast.error("Gagal menambahkan lampiran", { description: msg });
    } finally {
      setIsAddingAttachment(false);
    }
  };

  const handleSubmitBlank = () => {
    if (blankCountError) return;
    onInsertBlankPages({
      insertIndex: computeInsertIndex(),
      count: parsedBlankCount,
      width: blankDimensions.width,
      height: blankDimensions.height,
      paperLabel: blankDimensions.label,
    });
    onClose();
  };

  const handleSubmitExternalPdf = () => {
    if (!externalPdf || externalSelectionResult.error) return;
    if (externalSelectionResult.indices.length === 0) return;

    const chosenPages = externalSelectionResult.indices.map(
      (idx) => externalPdf.pages[idx]
    );
    committedExternalRef.current = true;
    onInsertExternalPdfPages({
      sourceDoc: externalPdf.sourceDoc,
      pagesToInsert: chosenPages,
      insertIndex: computeInsertIndex(),
      existingAttachments: externalPdf.existingAttachments,
    });
    onClose();
  };

  const renderPositionPicker = () => (
    <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="insert-position-select">Posisi Penyisipan</Label>
        <Select
          value={position}
          onValueChange={(v) => setPosition(v as InsertPosition)}
        >
          <SelectTrigger id="insert-position-select" className="bg-white">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="before" disabled={pages.length === 0}>
              Sebelum halaman tertentu
            </SelectItem>
            <SelectItem value="after" disabled={pages.length === 0}>
              Sesudah halaman tertentu
            </SelectItem>
            <SelectItem value="start">Di awal dokumen (Hal. 1)</SelectItem>
            <SelectItem value="end">Di akhir dokumen</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {(position === "before" || position === "after") && pages.length > 0 && (
        <div className="space-y-1.5">
          <Label htmlFor="insert-target-page">Halaman Acuan</Label>
          <Select
            value={String(targetPageNum)}
            onValueChange={(v) => setTargetPageNum(Number(v))}
          >
            <SelectTrigger id="insert-target-page" className="bg-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {pages.map((p, i) => (
                <SelectItem key={p.id} value={String(i + 1)}>
                  Halaman {i + 1} ({p.paperLabel})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-[640px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <FilePlus2 className="h-4.5 w-4.5" />
            </span>
            Sisipkan ke Dokumen PDF
          </DialogTitle>
          <DialogDescription>
            Tambahkan halaman kosong, sisipkan halaman tertentu dari dokumen PDF
            lain, atau sematkan file lampiran ke dalam struktur PDF.
          </DialogDescription>
        </DialogHeader>

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Jenis penyisipan PDF"
          className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "blank"}
            onClick={() => setTab("blank")}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-all cursor-pointer",
              tab === "blank"
                ? "bg-white text-indigo-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            )}
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span>Halaman Kosong</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === "pdf"}
            onClick={() => setTab("pdf")}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-all cursor-pointer",
              tab === "pdf"
                ? "bg-white text-indigo-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            )}
          >
            <Files className="h-3.5 w-3.5" />
            <span>Dari PDF Lain</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === "attachment"}
            onClick={() => setTab("attachment")}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-all cursor-pointer",
              tab === "attachment"
                ? "bg-white text-indigo-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            )}
          >
            <Paperclip className="h-3.5 w-3.5" />
            <span>Lampiran</span>
            {attachments.length > 0 && (
              <span className="rounded-full bg-indigo-100 px-1.5 py-0.2 text-[10px] font-bold text-indigo-700">
                {attachments.length}
              </span>
            )}
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          {/* TAB 1: Blank Page */}
          {tab === "blank" && (
            <div className="space-y-4">
              {renderPositionPicker()}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="blank-count-input">
                    Jumlah Halaman Kosong
                  </Label>
                  <Input
                    id="blank-count-input"
                    type="number"
                    min={1}
                    max={20}
                    value={blankCount}
                    onChange={(e) => setBlankCount(e.target.value)}
                    className="font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="blank-paper-size">Ukuran Kertas</Label>
                  <Select
                    value={paperPreset}
                    onValueChange={(v) => setPaperPreset(v as PaperPresetId)}
                  >
                    <SelectTrigger id="blank-paper-size">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="match">
                        Sesuai halaman saat ini ({blankDimensions.label})
                      </SelectItem>
                      <SelectItem value="a4">{PAPER_PRESETS.a4.label}</SelectItem>
                      <SelectItem value="f4">{PAPER_PRESETS.f4.label}</SelectItem>
                      <SelectItem value="letter">
                        {PAPER_PRESETS.letter.label}
                      </SelectItem>
                      <SelectItem value="legal">
                        {PAPER_PRESETS.legal.label}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {paperPreset !== "match" && (
                <div className="space-y-1.5">
                  <Label>Orientasi</Label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setOrientation("portrait")}
                      className={cn(
                        "flex-1 rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer",
                        orientation === "portrait"
                          ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      )}
                    >
                      Potret (Vertikal)
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrientation("landscape")}
                      className={cn(
                        "flex-1 rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer",
                        orientation === "landscape"
                          ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      )}
                    >
                      Lanskap (Horizontal)
                    </button>
                  </div>
                </div>
              )}

              {blankCountError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{blankCountError}</span>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Pages from Another PDF */}
          {tab === "pdf" && (
            <div className="space-y-4">
              <input
                ref={externalPdfInputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="sr-only"
                onChange={(e) => {
                  void handleLoadExternalPdf(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />

              {!externalPdf ? (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => externalPdfInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      externalPdfInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingExternal(true);
                  }}
                  onDragLeave={() => setIsDraggingExternal(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingExternal(false);
                    void handleLoadExternalPdf(e.dataTransfer.files?.[0]);
                  }}
                  className={cn(
                    "flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-7 text-center transition-all cursor-pointer",
                    isDraggingExternal
                      ? "border-indigo-500 bg-indigo-50/70"
                      : "border-slate-200 bg-slate-50/70 hover:border-indigo-300 hover:bg-indigo-50/30"
                  )}
                >
                  {externalPdfLoading ? (
                    <div className="flex flex-col items-center gap-2">
                      <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
                      <p className="text-sm font-medium text-slate-700">
                        Membaca file PDF tambahan...
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-white text-indigo-600 shadow-xs ring-1 ring-slate-200/80">
                        <UploadCloud className="h-5 w-5" />
                      </div>
                      <p className="text-sm font-semibold text-slate-800">
                        Pilih atau tarik file PDF sumber
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Anda dapat menyisipkan semua halaman atau hanya halaman
                        tertentu
                      </p>
                    </>
                  )}
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-indigo-200/80 bg-indigo-50/35 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {externalPdf.sourceDoc.fileName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatFileSize(externalPdf.sourceDoc.fileSize)} ·{" "}
                        {externalPdf.pages.length} halaman
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Ganti file PDF"
                      onClick={() => {
                        cleanupUncommittedExternal(externalPdf);
                        setExternalPdf(null);
                      }}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>

                  {/* All vs Specific Pages */}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setExternalPageMode("all")}
                      className={cn(
                        "flex-1 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                        externalPageMode === "all"
                          ? "border-indigo-500 bg-white text-indigo-700 shadow-2xs"
                          : "border-slate-200 bg-white/60 text-slate-600 hover:bg-white"
                      )}
                    >
                      Semua Halaman (1–{externalPdf.pages.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setExternalPageMode("custom")}
                      className={cn(
                        "flex-1 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                        externalPageMode === "custom"
                          ? "border-indigo-500 bg-white text-indigo-700 shadow-2xs"
                          : "border-slate-200 bg-white/60 text-slate-600 hover:bg-white"
                      )}
                    >
                      Pilih Halaman Tertentu
                    </button>
                  </div>

                  {externalPageMode === "custom" && (
                    <div className="space-y-2.5 pt-1">
                      <div className="space-y-1">
                        <Label htmlFor="external-pdf-range">
                          Rentang halaman dari file ini
                        </Label>
                        <Input
                          id="external-pdf-range"
                          value={externalRangeInput}
                          onChange={(e) => handleRangeTextChange(e.target.value)}
                          placeholder="Contoh: 1-2, 4"
                          className="bg-white font-mono"
                        />
                      </div>

                      {externalPdf.pages.length <= 40 && (
                        <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto pt-0.5">
                          {externalPdf.pages.map((p, idx) => {
                            const active = externalSelectedSet.has(idx);
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => toggleExternalPageChip(idx)}
                                className={cn(
                                  "h-7 min-w-8 rounded-md border px-2 font-mono text-xs font-semibold transition-colors cursor-pointer",
                                  active
                                    ? "border-indigo-600 bg-indigo-600 text-white"
                                    : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300"
                                )}
                              >
                                {idx + 1}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {externalSelectionResult.error && (
                        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                          <span>{externalSelectionResult.error}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {externalPdfError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{externalPdfError}</span>
                </div>
              )}

              {renderPositionPicker()}
            </div>
          )}

          {/* TAB 3: File Attachments */}
          {tab === "attachment" && (
            <div className="space-y-4">
              <input
                ref={attachmentInputRef}
                type="file"
                multiple
                className="sr-only"
                onChange={(e) => {
                  if (e.target.files) {
                    void handleAttachmentFiles(e.target.files);
                    e.target.value = "";
                  }
                }}
              />

              <div className="space-y-1.5">
                <Label htmlFor="attachment-description">
                  Keterangan Lampiran{" "}
                  <span className="font-normal text-slate-400">(opsional)</span>
                </Label>
                <Input
                  id="attachment-description"
                  value={attachmentDesc}
                  onChange={(e) => setAttachmentDesc(e.target.value)}
                  placeholder="Contoh: Lampiran daftar hadir / data dukung Excel"
                />
              </div>

              <div
                role="button"
                tabIndex={0}
                onClick={() => attachmentInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    attachmentInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingAttachment(true);
                }}
                onDragLeave={() => setIsDraggingAttachment(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingAttachment(false);
                  void handleAttachmentFiles(e.dataTransfer.files);
                }}
                className={cn(
                  "flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-6 text-center transition-all cursor-pointer",
                  isDraggingAttachment
                    ? "border-indigo-500 bg-indigo-50/70"
                    : "border-slate-200 bg-slate-50/70 hover:border-indigo-300 hover:bg-indigo-50/30"
                )}
              >
                {isAddingAttachment ? (
                  <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
                ) : (
                  <>
                    <Paperclip className="mb-2 h-5 w-5 text-indigo-600" />
                    <p className="text-sm font-semibold text-slate-800">
                      Pilih atau tarik file lampiran ke sini
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Mendukung semua format (.pdf, .docx, .xlsx, gambar, .zip,
                      dll.) — disematkan di dalam struktur EmbeddedFiles PDF
                    </p>
                  </>
                )}
              </div>

              {/* Current Attachment List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">
                    Daftar Lampiran dalam PDF ({attachments.length})
                  </span>
                </div>

                {attachments.length === 0 ? (
                  <p className="rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-4 text-center text-xs text-slate-500">
                    Belum ada file lampiran yang disematkan.
                  </p>
                ) : (
                  <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                    {attachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white px-3 py-2"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Paperclip className="h-4 w-4 shrink-0 text-indigo-500" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p
                                className="truncate text-xs font-semibold text-slate-900"
                                title={att.fileName}
                              >
                                {att.fileName}
                              </p>
                              {att.isExisting && (
                                <Badge
                                  variant="secondary"
                                  className="text-[10px]"
                                >
                                  Bawaan PDF
                                </Badge>
                              )}
                            </div>
                            <p className="truncate text-[11px] text-slate-500">
                              {formatFileSize(att.size)}
                              {att.description ? ` · ${att.description}` : ""}
                            </p>
                          </div>
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => onRemoveAttachment(att.id)}
                          aria-label={`Hapus lampiran ${att.fileName}`}
                          className="shrink-0 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="border-t border-slate-100 pt-4">
          <Button type="button" variant="outline" onClick={onClose}>
            {tab === "attachment" ? "Selesai" : "Batal"}
          </Button>

          {tab === "blank" && (
            <Button
              type="button"
              disabled={Boolean(blankCountError)}
              onClick={handleSubmitBlank}
            >
              <Plus className="h-4 w-4" />
              Sisipkan {parsedBlankCount || 1} Halaman Kosong
            </Button>
          )}

          {tab === "pdf" && (
            <Button
              type="button"
              disabled={
                !externalPdf ||
                externalPdfLoading ||
                Boolean(externalSelectionResult.error) ||
                externalSelectionResult.indices.length === 0
              }
              onClick={handleSubmitExternalPdf}
            >
              <Plus className="h-4 w-4" />
              Sisipkan {externalSelectionResult.indices.length} Halaman
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
