"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FilePlus2,
  GripVertical,
  Loader2,
  RotateCcw,
  RotateCw,
  Trash2,
  ZoomIn,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  getCachedThumbnail,
  renderPdfThumbnailDataUrl,
} from "@/lib/pdf/pdfjs-service";
import {
  SOURCE_FILE_COLORS,
  type RotationAngle,
  type SourcePdfDocument,
  type WorkspacePage,
} from "@/lib/pdf/types";
import { cn } from "@/lib/utils";

interface PageThumbnailCardProps {
  page: WorkspacePage;
  index: number;
  totalPages: number;
  sourceDoc?: SourcePdfDocument;
  isSelected: boolean;
  isDragging: boolean;
  dropPosition: "before" | "after" | null;
  onToggleSelect: (pageId: string, shiftKey: boolean) => void;
  onPreview: (pageId: string) => void;
  onRotate: (pageId: string, delta: RotationAngle) => void;
  onDelete: (pageId: string) => void;
  onMoveTo: (pageId: string, targetIndex: number) => void;
  onDragStart: (e: React.DragEvent<HTMLDivElement>, pageId: string) => void;
  onDragOver: (e: React.DragEvent<HTMLDivElement>, index: number) => void;
  onDrop: (e: React.DragEvent<HTMLDivElement>, index: number) => void;
  onDragEnd: () => void;
}

export const PageThumbnailCard = React.memo(function PageThumbnailCard({
  page,
  index,
  totalPages,
  sourceDoc,
  isSelected,
  isDragging,
  dropPosition,
  onToggleSelect,
  onPreview,
  onRotate,
  onDelete,
  onMoveTo,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: PageThumbnailCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [isVisible, setIsVisible] = useState(index < 18);
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(() => {
    if (
      page.kind === "pdf" &&
      page.sourceDocId &&
      page.sourcePageIndex !== undefined
    ) {
      return getCachedThumbnail(
        page.sourceDocId,
        page.sourcePageIndex,
        page.rotation
      );
    }
    return null;
  });
  const [renderFailed, setRenderFailed] = useState(false);

  // Lazy visibility detection for large PDFs
  useEffect(() => {
    if (isVisible) return;
    const node = cardRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "240px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [isVisible]);

  // Render PDF page thumbnail via PDF.js
  useEffect(() => {
    if (
      !isVisible ||
      page.kind !== "pdf" ||
      !page.sourceDocId ||
      page.sourcePageIndex === undefined ||
      !sourceDoc
    ) {
      return;
    }

    const cached = getCachedThumbnail(
      page.sourceDocId,
      page.sourcePageIndex,
      page.rotation
    );
    if (cached) {
      setThumbnailUrl(cached);
      setRenderFailed(false);
      return;
    }

    let cancelled = false;
    setRenderFailed(false);

    renderPdfThumbnailDataUrl(
      page.sourceDocId,
      sourceDoc.bytes,
      sourceDoc.fileName,
      page.sourcePageIndex,
      page.rotation,
      280
    )
      .then((url) => {
        if (!cancelled) {
          setThumbnailUrl(url);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRenderFailed(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    isVisible,
    page.kind,
    page.sourceDocId,
    page.sourcePageIndex,
    page.rotation,
    sourceDoc,
  ]);

  const colorTheme =
    sourceDoc !== undefined
      ? SOURCE_FILE_COLORS[sourceDoc.colorIndex % SOURCE_FILE_COLORS.length]
      : null;

  // Blank page visual aspect ratio accounting for user rotation
  const effectiveBlankWidth =
    page.rotation === 90 || page.rotation === 270 ? page.height : page.width;
  const effectiveBlankHeight =
    page.rotation === 90 || page.rotation === 270 ? page.width : page.height;
  const blankAspect = Math.max(
    0.55,
    Math.min(1.8, effectiveBlankWidth / Math.max(effectiveBlankHeight, 1))
  );

  return (
    <div
      ref={cardRef}
      draggable
      onDragStart={(e) => onDragStart(e, page.id)}
      onDragOver={(e) => onDragOver(e, index)}
      onDrop={(e) => onDrop(e, index)}
      onDragEnd={onDragEnd}
      className={cn(
        "group relative flex flex-col rounded-xl border bg-white transition-all duration-150 select-none",
        isSelected
          ? "border-indigo-500 ring-2 ring-indigo-500/20 shadow-sm"
          : "border-slate-200/90 hover:border-slate-300 hover:shadow-sm",
        isDragging && "opacity-45 scale-[0.98]"
      )}
    >
      {/* Drop position indicator lines */}
      {dropPosition === "before" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-2.5 top-2 bottom-2 z-20 w-1 rounded-full bg-indigo-600 shadow-sm"
        />
      )}
      {dropPosition === "after" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-2.5 top-2 bottom-2 z-20 w-1 rounded-full bg-indigo-600 shadow-sm"
        />
      )}

      {/* Card Top Strip: Checkbox, Source Tag, Rotation & Drag Handle */}
      <div className="flex items-center justify-between gap-1.5 border-b border-slate-100 px-2.5 py-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            type="button"
            role="checkbox"
            aria-checked={isSelected}
            aria-label={`Pilih halaman ${index + 1}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect(page.id, e.shiftKey);
            }}
            className={cn(
              "flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40",
              isSelected
                ? "border-indigo-600 bg-indigo-600 text-white"
                : "border-slate-300 bg-white text-transparent hover:border-indigo-400"
            )}
          >
            <Check className="h-3 w-3 stroke-[3]" />
          </button>

          <span
            className="flex min-w-0 items-center gap-1 text-[11px] font-medium text-slate-600"
            title={page.sourceFileName}
          >
            <span
              className={cn(
                "h-2 w-2 shrink-0 rounded-full",
                colorTheme ? colorTheme.dot : "bg-slate-400"
              )}
            />
            <span className="truncate">{page.sourceFileName}</span>
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {page.rotation !== 0 && (
            <span className="rounded bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200/80">
              {page.rotation}°
            </span>
          )}
          <span
            className="cursor-grab text-slate-300 transition-colors group-hover:text-slate-500 active:cursor-grabbing"
            title="Tarik untuk mengubah urutan halaman"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>

      {/* Thumbnail Stage */}
      <div
        onClick={(e) => onToggleSelect(page.id, e.shiftKey)}
        onDoubleClick={() => onPreview(page.id)}
        className="relative flex aspect-[4/5] w-full items-center justify-center overflow-hidden bg-slate-100/75 p-3 cursor-pointer"
      >
        {page.kind === "blank" ? (
          <div
            style={{
              aspectRatio: `${blankAspect}`,
              maxHeight: "100%",
              maxWidth: "100%",
              height: blankAspect <= 1 ? "100%" : "auto",
              width: blankAspect > 1 ? "100%" : "auto",
            }}
            className="flex flex-col items-center justify-center rounded border border-dashed border-slate-300 bg-white p-3 text-center shadow-xs"
          >
            <FilePlus2 className="mb-1.5 h-6 w-6 text-slate-300" />
            <span className="text-[11px] font-semibold text-slate-600">
              Halaman Kosong
            </span>
            <span className="mt-0.5 text-[10px] text-slate-400">
              {page.paperLabel}
            </span>
          </div>
        ) : thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={thumbnailUrl}
            alt={`Pratinjau halaman ${index + 1} dari ${page.sourceFileName}`}
            draggable={false}
            className="max-h-full max-w-full rounded-[3px] border border-slate-200/90 bg-white object-contain shadow-xs"
          />
        ) : renderFailed ? (
          <div className="flex flex-col items-center justify-center gap-1 text-center text-xs text-slate-400">
            <span>Gagal memuat pratinjau</span>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-1.5 text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-500" />
            <span className="text-[11px]">Merender...</span>
          </div>
        )}

        {/* Quick Floating Preview Button */}
        <div className="absolute right-2 bottom-2 opacity-90 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={(e) => {
                  e.stopPropagation();
                  onPreview(page.id);
                }}
                aria-label={`Pratinjau penuh halaman ${index + 1}`}
                className="h-7 w-7 rounded-lg bg-white/95 shadow-sm backdrop-blur-xs hover:border-indigo-300 hover:text-indigo-700"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Pratinjau &amp; Zoom</TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Page Number & Per-Page Action Footer */}
      <div className="space-y-1.5 border-t border-slate-100 px-2.5 py-2">
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1.5">
            <span className="inline-flex h-5 min-w-6 items-center justify-center rounded-md bg-slate-900 px-1.5 font-mono text-[11px] font-semibold text-white tabular-nums">
              {index + 1}
            </span>
            <span className="text-[11px] text-slate-500">
              {page.kind === "pdf" && page.sourcePageIndex !== undefined
                ? `Asli #${page.sourcePageIndex + 1}`
                : page.paperLabel}
            </span>
          </div>

          <span className="text-[10px] font-medium text-slate-400">
            {page.paperLabel}
          </span>
        </div>

        {/* Action Controls Row: Rotate 90/180/270, Quick Reorder, Delete */}
        <div className="flex items-center justify-between gap-0.5 pt-0.5">
          {/* Rotate controls */}
          <div className="flex items-center gap-0.5">
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => onRotate(page.id, 270)}
                  aria-label={`Putar halaman ${index + 1} 270 derajat (berlawanan jarum jam)`}
                  className="inline-flex h-6.5 w-6.5 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-indigo-600 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Putar 270° (-90°)</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => onRotate(page.id, 90)}
                  aria-label={`Putar halaman ${index + 1} 90 derajat (searah jarum jam)`}
                  className="inline-flex h-6.5 w-6.5 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-indigo-600 cursor-pointer"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Putar 90° Searah</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => onRotate(page.id, 180)}
                  aria-label={`Putar halaman ${index + 1} 180 derajat`}
                  className="inline-flex h-6.5 items-center justify-center rounded-md px-1 font-mono text-[10px] font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-indigo-600 cursor-pointer"
                >
                  180°
                </button>
              </TooltipTrigger>
              <TooltipContent>Putar 180°</TooltipContent>
            </Tooltip>
          </div>

          {/* Quick Reorder + Delete */}
          <div className="flex items-center gap-0.5">
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => onMoveTo(page.id, 0)}
                  aria-label={`Pindahkan halaman ${index + 1} ke awal`}
                  className="inline-flex h-6.5 w-6 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:pointer-events-none disabled:opacity-30 cursor-pointer"
                >
                  <ChevronsLeft className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Pindah ke Awal</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => onMoveTo(page.id, index - 1)}
                  aria-label={`Geser halaman ${index + 1} ke kiri`}
                  className="inline-flex h-6.5 w-5.5 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:pointer-events-none disabled:opacity-30 cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Geser Kiri</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  disabled={index === totalPages - 1}
                  onClick={() => onMoveTo(page.id, index + 1)}
                  aria-label={`Geser halaman ${index + 1} ke kanan`}
                  className="inline-flex h-6.5 w-5.5 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:pointer-events-none disabled:opacity-30 cursor-pointer"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Geser Kanan</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  disabled={index === totalPages - 1}
                  onClick={() => onMoveTo(page.id, totalPages - 1)}
                  aria-label={`Pindahkan halaman ${index + 1} ke akhir`}
                  className="inline-flex h-6.5 w-6 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:pointer-events-none disabled:opacity-30 cursor-pointer"
                >
                  <ChevronsRight className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Pindah ke Akhir</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => onDelete(page.id)}
                  aria-label={`Hapus halaman ${index + 1}`}
                  className="inline-flex h-6.5 w-6.5 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Hapus Halaman</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </div>
    </div>
  );
});
