"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Bookmark,
  Check,
  Download,
  FileArchive,
  FileText,
  Hash,
  Loader2,
  Scissors,
  SlidersHorizontal,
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
import { saveBlobWithFileSaver } from "@/lib/docx/save-file";
import {
  downloadPdfBytes,
  packageSplitOutputsAsZip,
  splitWorkspacePdf,
} from "@/lib/pdf/pdf-engine";
import {
  buildBookmarkSplitSegments,
  buildIntervalSplitSegments,
  parseCustomSplitRanges,
  resolveWorkspaceBookmarks,
  stripPdfExtension,
} from "@/lib/pdf/range-parser";
import type {
  ProgressState,
  SourcePdfDocument,
  WorkspacePage,
} from "@/lib/pdf/types";
import { cn, sanitizeFileName } from "@/lib/utils";

type SplitMode = "range" | "interval" | "bookmark";
type DownloadFormat = "zip" | "individual";

interface SplitPdfModalProps {
  open: boolean;
  pages: WorkspacePage[];
  sourceDocs: Record<string, SourcePdfDocument>;
  baseFileName: string;
  onClose: () => void;
}

export function SplitPdfModal({
  open,
  pages,
  sourceDocs,
  baseFileName,
  onClose,
}: SplitPdfModalProps) {
  const [mode, setMode] = useState<SplitMode>("range");
  const [rangeInput, setRangeInput] = useState("");
  const [mergeRangesIntoOne, setMergeRangesIntoOne] = useState(false);
  const [intervalInput, setIntervalInput] = useState("2");
  const [bookmarkLevelFilter, setBookmarkLevelFilter] = useState<"top" | "all">(
    "top"
  );
  const [selectedBookmarkIds, setSelectedBookmarkIds] = useState<Set<string>>(
    new Set()
  );
  const [downloadFormat, setDownloadFormat] = useState<DownloadFormat>("zip");
  const [isSplitting, setIsSplitting] = useState(false);
  const [progress, setProgress] = useState<ProgressState | null>(null);

  const totalPages = pages.length;

  const allResolvedBookmarks = useMemo(
    () => resolveWorkspaceBookmarks(pages, sourceDocs),
    [pages, sourceDocs]
  );

  const minBookmarkLevel = useMemo(() => {
    if (allResolvedBookmarks.length === 0) return 0;
    return Math.min(...allResolvedBookmarks.map((b) => b.level));
  }, [allResolvedBookmarks]);

  const visibleBookmarks = useMemo(() => {
    if (bookmarkLevelFilter === "all") return allResolvedBookmarks;
    return allResolvedBookmarks.filter((b) => b.level === minBookmarkLevel);
  }, [allResolvedBookmarks, bookmarkLevelFilter, minBookmarkLevel]);

  // Initialize sensible defaults when opening
  useEffect(() => {
    if (!open) return;
    setProgress(null);
    setIsSplitting(false);
    if (!rangeInput && totalPages > 0) {
      if (totalPages === 1) {
        setRangeInput("1");
      } else if (totalPages <= 4) {
        setRangeInput(`1, 2-${totalPages}`);
      } else {
        const mid = Math.ceil(totalPages / 2);
        setRangeInput(`1-${mid}, ${mid + 1}-${totalPages}`);
      }
    }
    setIntervalInput(String(Math.min(2, Math.max(1, totalPages))));
  }, [open, totalPages, rangeInput]);

  // Keep selected bookmarks synced when filter/bookmarks change
  useEffect(() => {
    setSelectedBookmarkIds(new Set(visibleBookmarks.map((b) => b.id)));
  }, [visibleBookmarks]);

  // Compute live split preview & validation
  const { segments, validationError } = useMemo(() => {
    if (mode === "range") {
      const res = parseCustomSplitRanges(rangeInput, totalPages, baseFileName, {
        mergeIntoSingle: mergeRangesIntoOne,
      });
      return { segments: res.segments, validationError: res.error };
    }

    if (mode === "interval") {
      const parsedInterval = Number(intervalInput.trim());
      const res = buildIntervalSplitSegments(
        parsedInterval,
        totalPages,
        baseFileName
      );
      return { segments: res.segments, validationError: res.error };
    }

    const res = buildBookmarkSplitSegments(
      visibleBookmarks,
      selectedBookmarkIds,
      totalPages,
      baseFileName
    );
    return { segments: res.segments, validationError: res.error };
  }, [
    mode,
    rangeInput,
    mergeRangesIntoOne,
    intervalInput,
    visibleBookmarks,
    selectedBookmarkIds,
    totalPages,
    baseFileName,
  ]);

  const toggleBookmark = (id: string) => {
    setSelectedBookmarkIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleExecuteSplit = async () => {
    if (validationError || segments.length === 0) return;
    setIsSplitting(true);
    setProgress({ percent: 5, label: "Memulai pemecahan dokumen PDF..." });

    try {
      const outputs = await splitWorkspacePdf(
        pages,
        sourceDocs,
        segments,
        (p) => setProgress(p)
      );

      if (outputs.length === 1) {
        await downloadPdfBytes(outputs[0].bytes, outputs[0].fileName);
        toast.success("PDF berhasil dipecah", {
          description: `File "${outputs[0].fileName}" (${outputs[0].pageCount} halaman) mulai diunduh.`,
        });
      } else if (downloadFormat === "zip") {
        const zipBlob = await packageSplitOutputsAsZip(outputs, (p) =>
          setProgress(p)
        );
        const zipName = `${sanitizeFileName(stripPdfExtension(baseFileName || "dokumen"))}_split_${outputs.length}_file.zip`;
        await saveBlobWithFileSaver(zipBlob, zipName);
        toast.success(`${outputs.length} file PDF berhasil dipecah`, {
          description: `Dikemas ke dalam arsip "${zipName}".`,
        });
      } else {
        for (let i = 0; i < outputs.length; i++) {
          await downloadPdfBytes(outputs[i].bytes, outputs[i].fileName);
          // Slight stagger so browsers don't suppress consecutive downloads
          if (i < outputs.length - 1) {
            await new Promise((r) => setTimeout(r, 180));
          }
        }
        toast.success(`${outputs.length} file PDF berhasil diunduh`, {
          description: "Seluruh bagian dokumen telah disimpan ke perangkat Anda.",
        });
      }

      onClose();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Gagal memecah dokumen PDF.";
      toast.error("Gagal memecah PDF", { description: msg });
    } finally {
      setIsSplitting(false);
      setProgress(null);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && !isSplitting && onClose()}
    >
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-[660px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Scissors className="h-4.5 w-4.5" />
            </span>
            Split / Pecah Dokumen PDF
          </DialogTitle>
          <DialogDescription>
            Pecah {totalPages} halaman aktif di workspace menjadi beberapa file
            PDF terpisah berdasarkan rentang kustom, interval tetap, atau
            bookmark dokumen.
          </DialogDescription>
        </DialogHeader>

        {/* Split Mode Tabs */}
        <div
          role="tablist"
          aria-label="Metode pemecahan PDF"
          className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "range"}
            onClick={() => setMode("range")}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all cursor-pointer",
              mode === "range"
                ? "bg-white text-indigo-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Rentang Kustom</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === "interval"}
            onClick={() => setMode("interval")}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all cursor-pointer",
              mode === "interval"
                ? "bg-white text-indigo-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            )}
          >
            <Hash className="h-3.5 w-3.5" />
            <span>Interval Tetap</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === "bookmark"}
            onClick={() => setMode("bookmark")}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all cursor-pointer",
              mode === "bookmark"
                ? "bg-white text-indigo-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            )}
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>Bookmark</span>
            {allResolvedBookmarks.length > 0 && (
              <span className="rounded-full bg-indigo-100 px-1.5 py-0.2 text-[10px] font-bold text-indigo-700">
                {allResolvedBookmarks.length}
              </span>
            )}
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          {/* Mode 1: Custom Range */}
          {mode === "range" && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="split-custom-range">
                  Rentang Halaman (pisahkan setiap file dengan koma)
                </Label>
                <Input
                  id="split-custom-range"
                  value={rangeInput}
                  onChange={(e) => setRangeInput(e.target.value)}
                  placeholder="Contoh: 1-3, 5, 8-12"
                  className="font-mono"
                />
                <p className="text-[11px] text-slate-500">
                  Setiap bagian yang dipisahkan koma menjadi 1 file PDF terpisah.
                  Total tersedia: <strong>1–{totalPages}</strong>.
                </p>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mergeRangesIntoOne}
                  onChange={(e) => setMergeRangesIntoOne(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>
                  Gabungkan seluruh rentang di atas ke dalam 1 file PDF saja
                </span>
              </label>
            </div>
          )}

          {/* Mode 2: Fixed Interval */}
          {mode === "interval" && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="split-interval-input">
                  Pecah setiap N halaman
                </Label>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    id="split-interval-input"
                    type="number"
                    min={1}
                    max={Math.max(1, totalPages)}
                    value={intervalInput}
                    onChange={(e) => setIntervalInput(e.target.value)}
                    className="w-28 font-mono"
                  />
                  <span className="text-xs text-slate-500">
                    halaman per file PDF
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500">Preset cepat:</span>
                {[1, 2, 3, 5, 10]
                  .filter((n) => n <= Math.max(1, totalPages))
                  .map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setIntervalInput(String(n))}
                      className={cn(
                        "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                        intervalInput === String(n)
                          ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      )}
                    >
                      Setiap {n} hal.
                    </button>
                  ))}
              </div>
            </div>
          )}

          {/* Mode 3: Bookmark / Outline */}
          {mode === "bookmark" && (
            <div className="space-y-3">
              {allResolvedBookmarks.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-600" />
                    <div className="space-y-2">
                      <p className="text-sm font-semibold text-amber-900">
                        Bookmark / Outline tidak ditemukan
                      </p>
                      <p className="text-xs leading-relaxed text-amber-800">
                        Dokumen PDF yang sedang dimuat tidak memiliki metadata
                        daftar isi (bookmark/outline) di dalamnya. Anda tetap
                        dapat memecah dokumen ini menggunakan metode Rentang
                        Kustom atau Interval Tetap.
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="bg-white"
                          onClick={() => setMode("range")}
                        >
                          Gunakan Rentang Kustom
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="bg-white"
                          onClick={() => setMode("interval")}
                        >
                          Gunakan Interval Tetap
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setBookmarkLevelFilter("top")}
                        className={cn(
                          "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                          bookmarkLevelFilter === "top"
                            ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        )}
                      >
                        Bab Utama (Level {minBookmarkLevel + 1})
                      </button>
                      <button
                        type="button"
                        onClick={() => setBookmarkLevelFilter("all")}
                        className={cn(
                          "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                          bookmarkLevelFilter === "all"
                            ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        )}
                      >
                        Semua Level ({allResolvedBookmarks.length})
                      </button>
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedBookmarkIds(
                            new Set(visibleBookmarks.map((b) => b.id))
                          )
                        }
                        className="font-medium text-indigo-600 hover:underline cursor-pointer"
                      >
                        Pilih Semua
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={() => setSelectedBookmarkIds(new Set())}
                        className="font-medium text-slate-500 hover:underline cursor-pointer"
                      >
                        Kosongkan
                      </button>
                    </div>
                  </div>

                  <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-slate-200/80 bg-slate-50/60 p-2">
                    {visibleBookmarks.map((bm) => {
                      const checked = selectedBookmarkIds.has(bm.id);
                      return (
                        <button
                          key={bm.id}
                          type="button"
                          onClick={() => toggleBookmark(bm.id)}
                          style={{
                            paddingLeft: `${10 + Math.min(bm.level - minBookmarkLevel, 4) * 14}px`,
                          }}
                          className={cn(
                            "flex w-full items-center justify-between gap-2 rounded-lg py-1.5 pr-2.5 text-left text-xs transition-colors cursor-pointer",
                            checked
                              ? "bg-white text-slate-900 shadow-2xs ring-1 ring-indigo-200/80"
                              : "text-slate-600 hover:bg-white/70"
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={cn(
                                "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                                checked
                                  ? "border-indigo-600 bg-indigo-600 text-white"
                                  : "border-slate-300 bg-white text-transparent"
                              )}
                            >
                              <Check className="h-3 w-3 stroke-[3]" />
                            </span>
                            <span className="truncate font-medium">
                              {bm.title}
                            </span>
                          </div>
                          <Badge
                            variant="secondary"
                            className="shrink-0 font-mono text-[10px]"
                          >
                            Hal. {bm.workspacePageIndex + 1}
                          </Badge>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Inline Validation Error */}
          {validationError &&
            !(mode === "bookmark" && allResolvedBookmarks.length === 0) && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{validationError}</span>
              </div>
            )}

          {/* Output Preview List */}
          {segments.length > 0 && !validationError && (
            <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  Pratinjau Hasil Pemecahan ({segments.length} file PDF)
                </span>
                <span className="text-[11px] text-slate-500">
                  Total{" "}
                  {segments.reduce((sum, s) => sum + s.pageIndices.length, 0)}{" "}
                  halaman
                </span>
              </div>

              <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                {segments.map((seg, i) => (
                  <div
                    key={seg.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                      <span
                        className="truncate font-mono text-[11px] text-slate-800"
                        title={seg.fileName}
                      >
                        {i + 1}. {seg.fileName}
                      </span>
                    </div>
                    <Badge
                      variant="outline"
                      className="shrink-0 text-[10px] text-slate-600"
                    >
                      {seg.label} ({seg.pageIndices.length} hal.)
                    </Badge>
                  </div>
                ))}
              </div>

              {/* Download mode when multiple files */}
              {segments.length > 1 && (
                <div className="border-t border-slate-200/70 pt-2.5">
                  <p className="mb-1.5 text-[11px] font-medium text-slate-600">
                    Format Pengunduhan:
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setDownloadFormat("zip")}
                      className={cn(
                        "flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-all cursor-pointer",
                        downloadFormat === "zip"
                          ? "border-indigo-500 bg-indigo-50/70 text-indigo-900"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      )}
                    >
                      <FileArchive className="h-4 w-4 shrink-0 text-indigo-600" />
                      <div>
                        <div className="font-semibold">Arsip ZIP (.zip)</div>
                        <div className="text-[10px] text-slate-500">
                          Rekomendasi · 1 file unduhan
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDownloadFormat("individual")}
                      className={cn(
                        "flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-all cursor-pointer",
                        downloadFormat === "individual"
                          ? "border-indigo-500 bg-indigo-50/70 text-indigo-900"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      )}
                    >
                      <Download className="h-4 w-4 shrink-0 text-indigo-600" />
                      <div>
                        <div className="font-semibold">Unduh Terpisah</div>
                        <div className="text-[10px] text-slate-500">
                          {segments.length} file .pdf satu per satu
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Processing Progress */}
          {progress && (
            <div className="space-y-1.5 rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-3">
              <div className="flex items-center justify-between text-xs font-medium text-indigo-900">
                <span className="flex items-center gap-1.5">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                  {progress.label}
                </span>
                <span className="font-mono">{progress.percent}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-indigo-100">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all duration-150"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="border-t border-slate-100 pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSplitting}
          >
            Batal
          </Button>
          <Button
            type="button"
            disabled={
              isSplitting || Boolean(validationError) || segments.length === 0
            }
            onClick={() => void handleExecuteSplit()}
          >
            {isSplitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Memproses Split...
              </>
            ) : (
              <>
                <Scissors className="h-4 w-4" />
                {segments.length > 1 && downloadFormat === "zip"
                  ? `Pecah & Unduh ZIP (${segments.length} file)`
                  : `Pecah & Unduh (${segments.length} file)`}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
