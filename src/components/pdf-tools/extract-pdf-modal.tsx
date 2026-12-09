"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Download,
  FileOutput,
  Info,
  Loader2,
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
  buildPdfFromWorkspacePages,
  downloadPdfBytes,
} from "@/lib/pdf/pdf-engine";
import {
  ensurePdfExtension,
  formatPageIndicesCompact,
  parsePageSelectionList,
  stripPdfExtension,
} from "@/lib/pdf/range-parser";
import type {
  ProgressState,
  SourcePdfDocument,
  WorkspacePage,
} from "@/lib/pdf/types";
import { cn, sanitizeFileName } from "@/lib/utils";

interface ExtractPdfModalProps {
  open: boolean;
  pages: WorkspacePage[];
  selectedPageIds: Set<string>;
  sourceDocs: Record<string, SourcePdfDocument>;
  baseFileName: string;
  onClose: () => void;
}

export function ExtractPdfModal({
  open,
  pages,
  selectedPageIds,
  sourceDocs,
  baseFileName,
  onClose,
}: ExtractPdfModalProps) {
  const selectedIndices = useMemo(() => {
    const list: number[] = [];
    pages.forEach((p, idx) => {
      if (selectedPageIds.has(p.id)) list.push(idx);
    });
    return list;
  }, [pages, selectedPageIds]);

  const [mode, setMode] = useState<"selected" | "custom">("selected");
  const [rangeInput, setRangeInput] = useState("");
  const [outputName, setOutputName] = useState("");
  const [isExtracting, setIsExtracting] = useState(false);
  const [progress, setProgress] = useState<ProgressState | null>(null);

  useEffect(() => {
    if (!open) return;
    setIsExtracting(false);
    setProgress(null);

    const hasSelection = selectedIndices.length > 0;
    setMode(hasSelection ? "selected" : "custom");

    const defaultRange = hasSelection
      ? formatPageIndicesCompact(selectedIndices)
      : pages.length > 0
        ? "1"
        : "";
    setRangeInput(defaultRange);

    const safeBase = sanitizeFileName(stripPdfExtension(baseFileName || "dokumen"));
    setOutputName(`${safeBase}_ekstrak.pdf`);
  }, [open, selectedIndices, pages.length, baseFileName]);

  const { targetIndices, error } = useMemo(() => {
    if (mode === "selected") {
      if (selectedIndices.length === 0) {
        return {
          targetIndices: [] as number[],
          error:
            "Belum ada halaman yang diseleksi di workspace. Pilih halaman dengan checkbox atau gunakan mode Rentang Kustom.",
        };
      }
      return { targetIndices: selectedIndices, error: null };
    }
    const parsed = parsePageSelectionList(rangeInput, pages.length);
    return { targetIndices: parsed.indices, error: parsed.error };
  }, [mode, selectedIndices, rangeInput, pages.length]);

  const handleExtract = async () => {
    if (error || targetIndices.length === 0) return;

    setIsExtracting(true);
    setProgress({ percent: 5, label: "Menyiapkan halaman untuk diekstrak..." });
    try {
      const targetPages = targetIndices.map((idx) => pages[idx]);
      const bytes = await buildPdfFromWorkspacePages(
        targetPages,
        sourceDocs,
        [],
        (p) => setProgress(p)
      );
      const finalName = ensurePdfExtension(
        outputName.trim() || `${stripPdfExtension(baseFileName)}_ekstrak`
      );
      await downloadPdfBytes(bytes, finalName);

      toast.success(
        `${targetPages.length} halaman berhasil diekstrak`,
        {
          description: `Disimpan sebagai "${finalName}". Halaman di workspace utama tetap utuh.`,
        }
      );
      onClose();
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Gagal mengekstrak halaman PDF.";
      toast.error("Gagal mengekstrak PDF", { description: msg });
    } finally {
      setIsExtracting(false);
      setProgress(null);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && !isExtracting && onClose()}
    >
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <FileOutput className="h-4.5 w-4.5" />
            </span>
            Ekstrak Halaman PDF
          </DialogTitle>
          <DialogDescription>
            Unduh halaman tertentu sebagai file PDF terpisah tanpa menghapusnya
            dari workspace utama.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Source mode toggle */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1">
            <button
              type="button"
              onClick={() => setMode("selected")}
              className={cn(
                "rounded-lg px-3 py-2 text-xs font-semibold transition-all cursor-pointer",
                mode === "selected"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              Halaman Terpilih ({selectedIndices.length})
            </button>
            <button
              type="button"
              onClick={() => setMode("custom")}
              className={cn(
                "rounded-lg px-3 py-2 text-xs font-semibold transition-all cursor-pointer",
                mode === "custom"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              Rentang Kustom
            </button>
          </div>

          {mode === "selected" ? (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  Ringkasan Halaman Terpilih
                </span>
                <Badge variant="default">
                  {selectedIndices.length} halaman
                </Badge>
              </div>
              <p className="mt-1.5 font-mono text-xs text-slate-600">
                {selectedIndices.length > 0
                  ? `Halaman: ${formatPageIndicesCompact(selectedIndices)}`
                  : "Belum ada halaman yang dipilih."}
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="extract-custom-range">
                Nomor / Rentang Halaman
              </Label>
              <Input
                id="extract-custom-range"
                value={rangeInput}
                onChange={(e) => setRangeInput(e.target.value)}
                placeholder="Contoh: 1-3, 5, 8-10"
                className="font-mono"
              />
              <p className="text-[11px] text-slate-500">
                Total halaman di workspace: <strong>1–{pages.length}</strong>.
              </p>
            </div>
          )}

          {/* Output file name */}
          <div className="space-y-1.5">
            <Label htmlFor="extract-output-filename">Nama File Hasil</Label>
            <Input
              id="extract-output-filename"
              value={outputName}
              onChange={(e) => setOutputName(e.target.value)}
              placeholder="dokumen_ekstrak.pdf"
            />
          </div>

          {/* Non-destructive reassurance */}
          <div className="flex items-start gap-2 rounded-lg border border-indigo-100 bg-indigo-50/50 px-3 py-2 text-xs text-indigo-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
            <span>
              Halaman yang diekstrak akan langsung diunduh sebagai file PDF baru
              dan <strong>tidak akan dihapus</strong> dari workspace utama.
            </span>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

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

        <DialogFooter className="pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isExtracting}
          >
            Batal
          </Button>
          <Button
            type="button"
            disabled={isExtracting || Boolean(error) || targetIndices.length === 0}
            onClick={() => void handleExtract()}
          >
            {isExtracting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Mengekstrak...
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                Ekstrak &amp; Unduh ({targetIndices.length} hal.)
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
