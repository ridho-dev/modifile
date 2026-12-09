"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Download,
  FilePlus2,
  GripVertical,
  Layers,
  Loader2,
  Trash2,
} from "lucide-react";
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
import {
  SOURCE_FILE_COLORS,
  type SourcePdfDocument,
  type WorkspacePage,
} from "@/lib/pdf/types";
import { cn, formatFileSize } from "@/lib/utils";

interface MergeOrderModalProps {
  open: boolean;
  sourceDocs: Record<string, SourcePdfDocument>;
  sourceOrder: string[];
  pages: WorkspacePage[];
  isBusy: boolean;
  onClose: () => void;
  onAddFiles: (files: FileList | File[]) => Promise<void>;
  onRemoveSourceDoc: (docId: string) => void;
  onApplyOrderToWorkspace: (orderedDocIds: string[]) => void;
  onMergeAndDownload: (orderedDocIds: string[]) => Promise<void>;
}

export function MergeOrderModal({
  open,
  sourceDocs,
  sourceOrder,
  pages,
  isBusy,
  onClose,
  onAddFiles,
  onRemoveSourceDoc,
  onApplyOrderToWorkspace,
  onMergeAndDownload,
}: MergeOrderModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [localOrder, setLocalOrder] = useState<string[]>(sourceOrder);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  useEffect(() => {
    if (open) {
      setLocalOrder(sourceOrder.filter((id) => Boolean(sourceDocs[id])));
    }
  }, [open, sourceOrder, sourceDocs]);

  const activeCountByDoc = React.useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of pages) {
      if (p.kind === "pdf" && p.sourceDocId) {
        map[p.sourceDocId] = (map[p.sourceDocId] ?? 0) + 1;
      }
    }
    return map;
  }, [pages]);

  const moveItem = (fromIndex: number, toIndex: number) => {
    if (
      fromIndex === toIndex ||
      toIndex < 0 ||
      toIndex >= localOrder.length
    ) {
      return;
    }
    setLocalOrder((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const handleDrop = (targetIndex: number) => {
    if (dragIndex !== null && dragIndex !== targetIndex) {
      moveItem(dragIndex, targetIndex);
    }
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const totalActivePages = localOrder.reduce(
    (sum, id) => sum + (activeCountByDoc[id] ?? 0),
    0
  );

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !isBusy && onClose()}>
      <DialogContent className="flex max-h-[88vh] flex-col sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Layers className="h-4.5 w-4.5" />
            </span>
            Gabung PDF &amp; Atur Urutan File
          </DialogTitle>
          <DialogDescription>
            Tarik atau gunakan panah untuk mengatur urutan penggabungan dokumen
            PDF. Anda dapat menerapkan urutan ke grid thumbnail atau langsung
            mengunduh hasil gabungan.
          </DialogDescription>
        </DialogHeader>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          multiple
          className="sr-only"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              void onAddFiles(e.target.files);
              e.target.value = "";
            }
          }}
        />

        {/* Top Bar inside Modal */}
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs text-slate-500">
            <span className="font-semibold text-slate-800">
              {localOrder.length} file PDF
            </span>{" "}
            · {totalActivePages} halaman aktif
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={() => fileInputRef.current?.click()}
          >
            <FilePlus2 className="h-3.5 w-3.5 text-indigo-600" />
            Tambah File PDF
          </Button>
        </div>

        {/* Ordered File List */}
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
          {localOrder.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
              Belum ada file PDF yang dimuat. Klik &ldquo;Tambah File PDF&rdquo;
              untuk mulai menggabungkan dokumen.
            </div>
          ) : (
            localOrder.map((docId, idx) => {
              const doc = sourceDocs[docId];
              if (!doc) return null;
              const colorTheme =
                SOURCE_FILE_COLORS[doc.colorIndex % SOURCE_FILE_COLORS.length];
              const activeCount = activeCountByDoc[docId] ?? 0;

              return (
                <div
                  key={doc.id}
                  draggable
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverIndex(idx);
                  }}
                  onDragLeave={() => {
                    if (dragOverIndex === idx) setDragOverIndex(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDrop(idx);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  className={cn(
                    "flex items-center gap-3 rounded-xl border bg-white p-3 transition-all",
                    dragOverIndex === idx && dragIndex !== idx
                      ? "border-indigo-500 bg-indigo-50/40 ring-2 ring-indigo-500/20"
                      : "border-slate-200/90 hover:border-slate-300",
                    dragIndex === idx && "opacity-50"
                  )}
                >
                  <div
                    className="flex shrink-0 cursor-grab items-center gap-1.5 text-slate-400 active:cursor-grabbing"
                    title="Tarik untuk mengubah urutan file"
                  >
                    <GripVertical className="h-4 w-4" />
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 font-mono text-xs font-semibold text-slate-700">
                      {idx + 1}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "h-2.5 w-2.5 shrink-0 rounded-full",
                          colorTheme.dot
                        )}
                      />
                      <p
                        className="truncate text-sm font-semibold text-slate-900"
                        title={doc.fileName}
                      >
                        {doc.fileName}
                      </p>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>{formatFileSize(doc.fileSize)}</span>
                      <span>•</span>
                      <span>
                        {activeCount} dari {doc.pageCount} halaman di grid
                      </span>
                      {doc.bookmarks.length > 0 && (
                        <Badge
                          variant="outline"
                          className="h-5 gap-1 px-1.5 text-[10px]"
                        >
                          <Bookmark className="h-2.5 w-2.5 text-indigo-500" />
                          {doc.bookmarks.length} bookmark
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={idx === 0 || isBusy}
                      onClick={() => moveItem(idx, idx - 1)}
                      aria-label={`Naikkan ${doc.fileName}`}
                    >
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={idx === localOrder.length - 1 || isBusy}
                      onClick={() => moveItem(idx, idx + 1)}
                      aria-label={`Turunkan ${doc.fileName}`}
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={isBusy}
                      onClick={() => onRemoveSourceDoc(doc.id)}
                      aria-label={`Hapus ${doc.fileName}`}
                      className="text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <DialogFooter className="border-t border-slate-100 pt-4 sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            disabled={isBusy}
          >
            Tutup
          </Button>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              disabled={localOrder.length === 0 || isBusy}
              onClick={() => {
                onApplyOrderToWorkspace(localOrder);
                onClose();
              }}
            >
              Terapkan Urutan ke Grid
            </Button>
            <Button
              type="button"
              disabled={localOrder.length === 0 || totalActivePages === 0 || isBusy}
              onClick={() => void onMergeAndDownload(localOrder)}
            >
              {isBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Menggabungkan...
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  Gabung &amp; Unduh PDF
                </>
              )}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
