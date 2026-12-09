"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  FileOutput,
  FilePlus2,
  Loader2,
  RotateCcw,
  RotateCw,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { renderPdfPageHighRes } from "@/lib/pdf/pdfjs-service";
import type {
  RotationAngle,
  SourcePdfDocument,
  WorkspacePage,
} from "@/lib/pdf/types";

interface PagePreviewModalProps {
  open: boolean;
  pages: WorkspacePage[];
  activePageIndex: number;
  sourceDocs: Record<string, SourcePdfDocument>;
  onClose: () => void;
  onNavigate: (nextIndex: number) => void;
  onRotate: (pageId: string, delta: RotationAngle) => void;
  onInsertBlankAround: (pageId: string, position: "before" | "after") => void;
  onExtractSingle: (page: WorkspacePage, index: number) => void;
  onDelete: (pageId: string) => void;
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.25;

export function PagePreviewModal({
  open,
  pages,
  activePageIndex,
  sourceDocs,
  onClose,
  onNavigate,
  onRotate,
  onInsertBlankAround,
  onExtractSingle,
  onDelete,
}: PagePreviewModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [zoom, setZoom] = useState(1.1);
  const [isRendering, setIsRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);

  const page = pages[activePageIndex] ?? null;
  const sourceDoc =
    page?.sourceDocId !== undefined ? sourceDocs[page.sourceDocId] : undefined;

  // Keyboard navigation while preview is open
  useEffect(() => {
    if (!open || !page) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" && activePageIndex > 0) {
        e.preventDefault();
        onNavigate(activePageIndex - 1);
      } else if (e.key === "ArrowRight" && activePageIndex < pages.length - 1) {
        e.preventDefault();
        onNavigate(activePageIndex + 1);
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        setZoom((z) => Math.min(MAX_ZOOM, +(z + ZOOM_STEP).toFixed(2)));
      } else if (e.key === "-") {
        e.preventDefault();
        setZoom((z) => Math.max(MIN_ZOOM, +(z - ZOOM_STEP).toFixed(2)));
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, page, activePageIndex, pages.length, onNavigate]);

  // Render high-res page onto canvas
  useEffect(() => {
    if (
      !open ||
      !page ||
      page.kind !== "pdf" ||
      !page.sourceDocId ||
      page.sourcePageIndex === undefined ||
      !sourceDoc
    ) {
      setIsRendering(false);
      setRenderError(null);
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    const controller = new AbortController();
    setIsRendering(true);
    setRenderError(null);

    renderPdfPageHighRes(
      page.sourceDocId,
      sourceDoc.bytes,
      sourceDoc.fileName,
      page.sourcePageIndex,
      page.rotation,
      zoom,
      canvas,
      controller.signal
    )
      .then(() => {
        if (!controller.signal.aborted) {
          setIsRendering(false);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const name =
          err && typeof err === "object" && "name" in err
            ? String((err as { name: unknown }).name)
            : "";
        if (name === "RenderingCancelledException" || name === "AbortError") {
          return;
        }
        setIsRendering(false);
        setRenderError("Gagal merender pratinjau halaman ini.");
      });

    return () => {
      controller.abort();
    };
  }, [open, page, sourceDoc, zoom]);

  if (!page) return null;

  const blankDisplayWidth =
    (page.rotation === 90 || page.rotation === 270 ? page.height : page.width) *
    zoom;
  const blankDisplayHeight =
    (page.rotation === 90 || page.rotation === 270 ? page.width : page.height) *
    zoom;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="flex max-h-[92vh] w-[calc(100%-1.5rem)] max-w-5xl flex-col gap-0 overflow-hidden p-0">
        {/* Header */}
        <DialogHeader className="border-b border-slate-200/80 px-5 py-3.5 pr-12">
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle className="text-base">
              Pratinjau Halaman {activePageIndex + 1} dari {pages.length}
            </DialogTitle>
            <Badge variant="secondary" className="font-normal">
              {page.sourceFileName}
              {page.kind === "pdf" && page.sourcePageIndex !== undefined
                ? ` · Asli #${page.sourcePageIndex + 1}`
                : ""}
            </Badge>
            <Badge variant="outline">{page.paperLabel}</Badge>
            {page.rotation !== 0 && (
              <Badge variant="warning">Rotasi +{page.rotation}°</Badge>
            )}
          </div>
          <DialogDescription className="sr-only">
            Pratinjau resolusi tinggi, kontrol zoom, dan manipulasi halaman PDF.
          </DialogDescription>
        </DialogHeader>

        {/* Action & Zoom Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/90 px-4 py-2.5">
          {/* Navigation + Zoom */}
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={activePageIndex <= 0}
              onClick={() => onNavigate(activePageIndex - 1)}
              aria-label="Halaman sebelumnya"
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Sebelumnya</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={activePageIndex >= pages.length - 1}
              onClick={() => onNavigate(activePageIndex + 1)}
              aria-label="Halaman berikutnya"
            >
              <span className="hidden sm:inline">Berikutnya</span>
              <ChevronRight className="h-4 w-4" />
            </Button>

            <div className="mx-1 h-5 w-px bg-slate-200" />

            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              disabled={zoom <= MIN_ZOOM}
              onClick={() =>
                setZoom((z) => Math.max(MIN_ZOOM, +(z - ZOOM_STEP).toFixed(2)))
              }
              aria-label="Perkecil zoom"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </Button>
            <button
              type="button"
              onClick={() => setZoom(1.1)}
              title="Reset zoom ke standar"
              className="min-w-13 rounded-md border border-slate-200 bg-white px-2 py-1 text-center font-mono text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {Math.round(zoom * 100)}%
            </button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              disabled={zoom >= MAX_ZOOM}
              onClick={() =>
                setZoom((z) => Math.min(MAX_ZOOM, +(z + ZOOM_STEP).toFixed(2)))
              }
              aria-label="Perbesar zoom"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </Button>
          </div>

          {/* Page Manipulation Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onRotate(page.id, 270)}
              title="Putar 270° (-90° berlawanan jarum jam)"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>270°</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onRotate(page.id, 90)}
              title="Putar 90° searah jarum jam"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span>90°</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onRotate(page.id, 180)}
              title="Putar 180°"
            >
              <span>180°</span>
            </Button>

            <div className="mx-0.5 hidden h-5 w-px bg-slate-200 sm:block" />

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onInsertBlankAround(page.id, "after")}
              title="Sisipkan halaman kosong setelah halaman ini"
            >
              <FilePlus2 className="h-3.5 w-3.5 text-indigo-600" />
              <span className="hidden md:inline">+ Kosong</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onExtractSingle(page, activePageIndex)}
              title="Ekstrak & unduh halaman ini saja"
            >
              <FileOutput className="h-3.5 w-3.5 text-emerald-600" />
              <span className="hidden md:inline">Ekstrak</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                onDelete(page.id);
                if (pages.length <= 1) {
                  onClose();
                } else if (activePageIndex >= pages.length - 1) {
                  onNavigate(Math.max(0, pages.length - 2));
                }
              }}
              className="border-red-200 text-red-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
              title="Hapus halaman ini"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Hapus</span>
            </Button>
          </div>
        </div>

        {/* Scrollable High-Res Preview Viewport */}
        <div className="relative flex min-h-[380px] flex-1 items-start justify-center overflow-auto bg-slate-200/70 p-6">
          {page.kind === "blank" ? (
            <div
              style={{
                width: `${Math.round(blankDisplayWidth)}px`,
                height: `${Math.round(blankDisplayHeight)}px`,
              }}
              className="flex shrink-0 flex-col items-center justify-center rounded-sm border border-dashed border-slate-300 bg-white shadow-md"
            >
              <FilePlus2 className="mb-2 h-10 w-10 text-slate-300" />
              <p className="text-sm font-semibold text-slate-600">
                Halaman Kosong
              </p>
              <p className="mt-1 text-xs text-slate-400">{page.paperLabel}</p>
            </div>
          ) : (
            <div className="relative flex items-center justify-center">
              <canvas
                ref={canvasRef}
                className="rounded-sm bg-white shadow-lg ring-1 ring-slate-300/80"
              />
              {isRendering && (
                <div className="absolute inset-0 flex items-center justify-center rounded-sm bg-white/60 backdrop-blur-[1px]">
                  <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm">
                    <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                    Memuat pratinjau...
                  </div>
                </div>
              )}
              {renderError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
                  {renderError}
                </div>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
