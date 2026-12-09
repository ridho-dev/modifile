import type {
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  RefProxy,
} from "pdfjs-dist/types/src/display/api";
import { generateId } from "@/lib/utils";
import {
  PdfToolError,
  type PdfAttachmentItem,
  type PdfBookmarkItem,
  type RotationAngle,
} from "./types";

type PdfJsModule = typeof import("pdfjs-dist/legacy/build/pdf.mjs");

let pdfjsPromise: Promise<PdfJsModule> | null = null;

async function getPdfJs(): Promise<PdfJsModule> {
  if (typeof window === "undefined") {
    throw new Error("PDF.js hanya dapat dijalankan di browser.");
  }
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist/legacy/build/pdf.mjs").then((mod) => {
      mod.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      return mod;
    });
  }
  return pdfjsPromise;
}

interface CachedPdfJsEntry {
  loadingTask: PDFDocumentLoadingTask;
  promise: Promise<PDFDocumentProxy>;
}

const docProxyCache = new Map<string, CachedPdfJsEntry>();
const thumbnailCache = new Map<string, string>();
const MAX_THUMBNAIL_CACHE = 500;

/**
 * Simple concurrency queue to prevent rendering dozens of PDF pages at once
 * when scrolling quickly through a large PDF.
 */
const MAX_CONCURRENT_RENDERS = 3;
let activeRenders = 0;
const renderWaitQueue: Array<() => void> = [];

function acquireRenderSlot(): Promise<void> {
  if (activeRenders < MAX_CONCURRENT_RENDERS) {
    activeRenders++;
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    renderWaitQueue.push(() => {
      activeRenders++;
      resolve();
    });
  });
}

function releaseRenderSlot(): void {
  activeRenders = Math.max(0, activeRenders - 1);
  const next = renderWaitQueue.shift();
  if (next) next();
}

function setThumbnailCache(key: string, dataUrl: string): void {
  if (thumbnailCache.size >= MAX_THUMBNAIL_CACHE) {
    const oldestKey = thumbnailCache.keys().next().value;
    if (oldestKey !== undefined) {
      thumbnailCache.delete(oldestKey);
    }
  }
  thumbnailCache.set(key, dataUrl);
}

export function getCachedThumbnail(
  sourceDocId: string,
  pageIndex: number,
  rotation: RotationAngle
): string | null {
  return thumbnailCache.get(`${sourceDocId}:${pageIndex}:${rotation}`) ?? null;
}

async function openPdfJsDocument(
  sourceDocId: string,
  bytes: Uint8Array,
  fileName: string
): Promise<PDFDocumentProxy> {
  const existing = docProxyCache.get(sourceDocId);
  if (existing) {
    return existing.promise;
  }

  const pdfjs = await getPdfJs();
  // Always slice bytes because pdf.js transfers TypedArrays to the worker thread
  const loadingTask = pdfjs.getDocument({
    data: bytes.slice(),
    disableWorkerRendering: true,
    useSystemFonts: true,
    verbosity: pdfjs.VerbosityLevel?.ERRORS ?? 0,
  });

  const promise = loadingTask.promise.catch((err: unknown) => {
    docProxyCache.delete(sourceDocId);
    const errName =
      err && typeof err === "object" && "name" in err
        ? String((err as { name: unknown }).name)
        : "";
    const errMsg = err instanceof Error ? err.message : String(err);

    if (
      errName === "PasswordException" ||
      /password|encrypted/i.test(errMsg)
    ) {
      throw new PdfToolError(
        "ENCRYPTED_PDF",
        `File "${fileName}" terproteksi kata sandi atau terenkripsi. Buka proteksi PDF terlebih dahulu sebelum mengeditnya.`
      );
    }

    throw new PdfToolError(
      "CORRUPT_PDF",
      `File "${fileName}" tidak dapat dibaca atau struktur PDF-nya rusak.`
    );
  });

  docProxyCache.set(sourceDocId, { loadingTask, promise });
  return promise;
}

interface RawOutlineNode {
  title?: string;
  dest?: string | Array<unknown> | null;
  items?: RawOutlineNode[];
}

async function resolveDestPageIndex(
  pdfDoc: PDFDocumentProxy,
  dest: string | Array<unknown> | null | undefined
): Promise<number | null> {
  if (!dest) return null;
  try {
    let explicitDest: Array<unknown> | null = null;
    if (typeof dest === "string") {
      explicitDest = await pdfDoc.getDestination(dest);
    } else if (Array.isArray(dest)) {
      explicitDest = dest;
    }

    if (!explicitDest || explicitDest.length === 0) return null;
    const ref = explicitDest[0];

    if (typeof ref === "number" && Number.isInteger(ref)) {
      return ref >= 0 && ref < pdfDoc.numPages ? ref : null;
    }

    if (ref && typeof ref === "object" && "num" in ref && "gen" in ref) {
      const idx = await pdfDoc.getPageIndex(ref as RefProxy);
      return idx >= 0 && idx < pdfDoc.numPages ? idx : null;
    }
  } catch {
    return null;
  }
  return null;
}

async function extractOutlineItems(
  pdfDoc: PDFDocumentProxy,
  sourceDocId: string,
  sourceFileName: string
): Promise<PdfBookmarkItem[]> {
  try {
    const outline = (await pdfDoc.getOutline()) as RawOutlineNode[] | null;
    if (!outline || outline.length === 0) return [];

    const results: PdfBookmarkItem[] = [];

    const walk = async (nodes: RawOutlineNode[], level: number) => {
      for (const node of nodes) {
        const title = (node.title ?? "").trim();
        const pageIndex = await resolveDestPageIndex(pdfDoc, node.dest);
        if (title && pageIndex !== null) {
          results.push({
            id: generateId(),
            title,
            sourceDocId,
            sourceFileName,
            sourcePageIndex: pageIndex,
            level,
          });
        }
        if (Array.isArray(node.items) && node.items.length > 0) {
          await walk(node.items, level + 1);
        }
      }
    };

    await walk(outline, 0);
    return results;
  } catch {
    return [];
  }
}

async function extractExistingAttachments(
  pdfDoc: PDFDocumentProxy
): Promise<PdfAttachmentItem[]> {
  try {
    const attachmentsMap = await pdfDoc.getAttachments();
    if (!attachmentsMap) return [];

    const entries: Array<[string, { filename?: string; description?: string; content?: Uint8Array | null }]> =
      attachmentsMap instanceof Map
        ? Array.from(attachmentsMap.entries())
        : Object.entries(attachmentsMap);

    const items: PdfAttachmentItem[] = [];
    for (const [key, meta] of entries) {
      let content = meta.content ?? null;
      if (!content && typeof pdfDoc.getAttachmentContent === "function") {
        content = await pdfDoc.getAttachmentContent(key);
      }
      if (!content || content.byteLength === 0) continue;

      const copy = new Uint8Array(content.byteLength);
      copy.set(content);

      items.push({
        id: generateId(),
        fileName: meta.filename || key,
        mimeType: "application/octet-stream",
        size: copy.byteLength,
        bytes: copy,
        description: meta.description || undefined,
        addedAt: Date.now(),
        isExisting: true,
      });
    }
    return items;
  } catch {
    return [];
  }
}

export interface PdfJsInspectionResult {
  numPages: number;
  bookmarks: PdfBookmarkItem[];
  existingAttachments: PdfAttachmentItem[];
}

export async function inspectPdfWithPdfJs(
  sourceDocId: string,
  fileName: string,
  bytes: Uint8Array
): Promise<PdfJsInspectionResult> {
  const pdfDoc = await openPdfJsDocument(sourceDocId, bytes, fileName);

  if (pdfDoc.numPages <= 0) {
    throw new PdfToolError(
      "EMPTY_PDF",
      `File "${fileName}" tidak memiliki halaman.`
    );
  }

  const [bookmarks, existingAttachments] = await Promise.all([
    extractOutlineItems(pdfDoc, sourceDocId, fileName),
    extractExistingAttachments(pdfDoc),
  ]);

  return {
    numPages: pdfDoc.numPages,
    bookmarks,
    existingAttachments,
  };
}

/**
 * Renders a PDF page thumbnail into a data URL (cached by docId + pageIndex + rotation).
 */
export async function renderPdfThumbnailDataUrl(
  sourceDocId: string,
  bytes: Uint8Array,
  fileName: string,
  pageIndex: number,
  rotation: RotationAngle,
  targetWidth = 280
): Promise<string> {
  const cacheKey = `${sourceDocId}:${pageIndex}:${rotation}`;
  const cached = thumbnailCache.get(cacheKey);
  if (cached) return cached;

  await acquireRenderSlot();
  try {
    // Re-check cache after acquiring slot
    const cachedAfterWait = thumbnailCache.get(cacheKey);
    if (cachedAfterWait) return cachedAfterWait;

    const pdfDoc = await openPdfJsDocument(sourceDocId, bytes, fileName);
    const page = await pdfDoc.getPage(pageIndex + 1);

    const effectiveRotation = (page.rotate + rotation) % 360;
    const baseViewport = page.getViewport({
      scale: 1,
      rotation: effectiveRotation,
    });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = (targetWidth / Math.max(baseViewport.width, 1)) * dpr;
    const viewport = page.getViewport({
      scale,
      rotation: effectiveRotation,
    });

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));

    const renderTask = page.render({
      canvas,
      viewport,
      background: "rgb(255,255,255)",
    });

    await renderTask.promise;

    const dataUrl = canvas.toDataURL("image/jpeg", 0.86);
    setThumbnailCache(cacheKey, dataUrl);

    // Explicitly shrink canvas to release GPU/bitmap buffer
    canvas.width = 0;
    canvas.height = 0;

    return dataUrl;
  } finally {
    releaseRenderSlot();
  }
}

/**
 * Renders a high-resolution PDF page directly onto a visible HTMLCanvasElement
 * for the zoomable Preview Modal. Returns a cancel handle.
 */
export async function renderPdfPageHighRes(
  sourceDocId: string,
  bytes: Uint8Array,
  fileName: string,
  pageIndex: number,
  rotation: RotationAngle,
  zoomScale: number,
  canvas: HTMLCanvasElement,
  signal?: AbortSignal
): Promise<{ width: number; height: number }> {
  const pdfDoc = await openPdfJsDocument(sourceDocId, bytes, fileName);
  if (signal?.aborted) {
    throw new DOMException("Render cancelled", "AbortError");
  }

  const page = await pdfDoc.getPage(pageIndex + 1);
  if (signal?.aborted) {
    throw new DOMException("Render cancelled", "AbortError");
  }

  const effectiveRotation = (page.rotate + rotation) % 360;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssViewport = page.getViewport({
    scale: zoomScale,
    rotation: effectiveRotation,
  });
  const renderViewport = page.getViewport({
    scale: zoomScale * dpr,
    rotation: effectiveRotation,
  });

  canvas.width = Math.max(1, Math.floor(renderViewport.width));
  canvas.height = Math.max(1, Math.floor(renderViewport.height));
  canvas.style.width = `${Math.floor(cssViewport.width)}px`;
  canvas.style.height = `${Math.floor(cssViewport.height)}px`;

  const renderTask = page.render({
    canvas,
    viewport: renderViewport,
    background: "rgb(255,255,255)",
  });

  const onAbort = () => {
    try {
      renderTask.cancel();
    } catch {
      // ignore cancellation race
    }
  };

  if (signal) {
    signal.addEventListener("abort", onAbort, { once: true });
  }

  try {
    await renderTask.promise;
    return {
      width: Math.floor(cssViewport.width),
      height: Math.floor(cssViewport.height),
    };
  } finally {
    if (signal) {
      signal.removeEventListener("abort", onAbort);
    }
  }
}

export async function disposePdfJsDocument(sourceDocId: string): Promise<void> {
  // Remove cached thumbnails for this doc
  const prefix = `${sourceDocId}:`;
  for (const key of thumbnailCache.keys()) {
    if (key.startsWith(prefix)) {
      thumbnailCache.delete(key);
    }
  }

  const entry = docProxyCache.get(sourceDocId);
  docProxyCache.delete(sourceDocId);
  if (entry) {
    try {
      await entry.loadingTask.destroy();
    } catch {
      // ignore cleanup error
    }
  }
}

export async function disposeAllPdfJsDocuments(): Promise<void> {
  thumbnailCache.clear();
  const entries = Array.from(docProxyCache.values());
  docProxyCache.clear();
  await Promise.allSettled(
    entries.map(async (entry) => {
      await entry.loadingTask.destroy();
    })
  );
}
