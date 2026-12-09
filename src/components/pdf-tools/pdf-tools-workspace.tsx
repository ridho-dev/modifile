"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  FileOutput,
  FilePlus2,
  FileStack,
  Layers,
  Loader2,
  Minus,
  Paperclip,
  Redo2,
  RotateCcw,
  RotateCw,
  Scissors,
  ShieldCheck,
  Trash2,
  Undo2,
  UploadCloud,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  buildPdfFromWorkspacePages,
  downloadPdfBytes,
  validateAndLoadPdfFile,
} from "@/lib/pdf/pdf-engine";
import { disposeAllPdfJsDocuments } from "@/lib/pdf/pdfjs-service";
import {
  ensurePdfExtension,
  formatPageIndicesCompact,
  normalizeRotation,
  resolveWorkspaceBookmarks,
  stripPdfExtension,
} from "@/lib/pdf/range-parser";
import {
  SOURCE_FILE_COLORS,
  type PdfAttachmentItem,
  type ProgressState,
  type RotationAngle,
  type SourcePdfDocument,
  type WorkspacePage,
  type WorkspaceSnapshot,
} from "@/lib/pdf/types";
import { cn, formatFileSize, generateId, sanitizeFileName } from "@/lib/utils";
import { ExtractPdfModal } from "./extract-pdf-modal";
import { InsertPdfModal, type InsertModalTab } from "./insert-pdf-modal";
import { MergeOrderModal } from "./merge-order-modal";
import { PagePreviewModal } from "./page-preview-modal";
import { PageThumbnailCard } from "./page-thumbnail-card";
import { SplitPdfModal } from "./split-pdf-modal";

const MAX_HISTORY = 50;
const INTERNAL_DRAG_MIME = "application/x-modifile-pdf-page";

function cloneSnapshot(snapshot: WorkspaceSnapshot): WorkspaceSnapshot {
  return {
    pages: snapshot.pages.map((p) => ({ ...p })),
    attachments: snapshot.attachments.map((a) => ({ ...a })),
    sourceOrder: [...snapshot.sourceOrder],
  };
}

export function PdfToolsWorkspace() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Loaded source PDF documents & original clean baseline per source doc
  const [sourceDocs, setSourceDocs] = useState<
    Record<string, SourcePdfDocument>
  >({});
  const [sourceInitialPages, setSourceInitialPages] = useState<
    Record<string, WorkspacePage[]>
  >({});
  const [sourceInitialAttachments, setSourceInitialAttachments] = useState<
    Record<string, PdfAttachmentItem[]>
  >({});
  const colorCounterRef = useRef(0);

  // Live editable workspace state
  const [sourceOrder, setSourceOrder] = useState<string[]>([]);
  const [pages, setPages] = useState<WorkspacePage[]>([]);
  const [attachments, setAttachments] = useState<PdfAttachmentItem[]>([]);
  const [exportFileName, setExportFileName] = useState("dokumen-pdf.pdf");

  // History for Undo / Redo
  const [historyPast, setHistoryPast] = useState<WorkspaceSnapshot[]>([]);
  const [historyFuture, setHistoryFuture] = useState<WorkspaceSnapshot[]>([]);

  // Selection state
  const [selectedPageIds, setSelectedPageIds] = useState<Set<string>>(
    new Set()
  );
  const [lastSelectedIndex, setLastSelectedIndex] = useState<number | null>(
    null
  );

  // Drag & drop state
  const [draggedPageId, setDraggedPageId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    index: number;
    position: "before" | "after";
  } | null>(null);
  const [isExternalFileDrag, setIsExternalFileDrag] = useState(false);
  const externalDragDepthRef = useRef(0);

  // Busy / Progress / Errors
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isExtractingQuick, setIsExtractingQuick] = useState(false);
  const [progress, setProgress] = useState<ProgressState | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Modals
  const [previewPageIndex, setPreviewPageIndex] = useState<number | null>(null);
  const [isMergeModalOpen, setIsMergeModalOpen] = useState(false);
  const [isSplitModalOpen, setIsSplitModalOpen] = useState(false);
  const [insertModalState, setInsertModalState] = useState<{
    open: boolean;
    tab: InsertModalTab;
  }>({ open: false, tab: "blank" });
  const [isExtractModalOpen, setIsExtractModalOpen] = useState(false);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);

  const isBusy = isLoadingFiles || isExporting || isExtractingQuick;
  const hasLoadedDocs = sourceOrder.length > 0;

  // Cleanup PDF.js worker caches when leaving the module
  useEffect(() => {
    return () => {
      void disposeAllPdfJsDocuments();
    };
  }, []);

  const currentSnapshot = useCallback(
    (): WorkspaceSnapshot =>
      cloneSnapshot({ pages, attachments, sourceOrder }),
    [pages, attachments, sourceOrder]
  );

  const pushHistoryAndApply = useCallback(
    (next: Partial<WorkspaceSnapshot>) => {
      const snap = currentSnapshot();
      setHistoryPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), snap]);
      setHistoryFuture([]);
      if (next.pages !== undefined) setPages(next.pages);
      if (next.attachments !== undefined) setAttachments(next.attachments);
      if (next.sourceOrder !== undefined) setSourceOrder(next.sourceOrder);
    },
    [currentSnapshot]
  );

  // Count bookmarks available in workspace
  const workspaceBookmarks = useMemo(
    () => resolveWorkspaceBookmarks(pages, sourceDocs),
    [pages, sourceDocs]
  );

  // Selection metrics
  const selectedOrderedPages = useMemo(
    () => pages.filter((p) => selectedPageIds.has(p.id)),
    [pages, selectedPageIds]
  );
  const selectedCount = selectedOrderedPages.length;
  const allSelected = pages.length > 0 && selectedCount === pages.length;
  const someSelected = selectedCount > 0 && !allSelected;

  const firstSelectedPageNumber = useMemo(() => {
    const idx = pages.findIndex((p) => selectedPageIds.has(p.id));
    return idx >= 0 ? idx + 1 : 1;
  }, [pages, selectedPageIds]);

  // --- Undo / Redo / Reset ---
  const handleUndo = useCallback(() => {
    if (historyPast.length === 0) return;
    const previous = historyPast[historyPast.length - 1];
    const current = currentSnapshot();

    setHistoryPast((prev) => prev.slice(0, -1));
    setHistoryFuture((prev) => [current, ...prev.slice(0, MAX_HISTORY - 1)]);

    setPages(previous.pages);
    setAttachments(previous.attachments);
    setSourceOrder(previous.sourceOrder);
    setSelectedPageIds((prev) => {
      const validIds = new Set(previous.pages.map((p) => p.id));
      const filtered = new Set<string>();
      prev.forEach((id) => {
        if (validIds.has(id)) filtered.add(id);
      });
      return filtered;
    });
    toast.info("Perubahan dibatalkan (Undo)");
  }, [historyPast, currentSnapshot]);

  const handleRedo = useCallback(() => {
    if (historyFuture.length === 0) return;
    const next = historyFuture[0];
    const current = currentSnapshot();

    setHistoryFuture((prev) => prev.slice(1));
    setHistoryPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), current]);

    setPages(next.pages);
    setAttachments(next.attachments);
    setSourceOrder(next.sourceOrder);
    toast.info("Perubahan diterapkan kembali (Redo)");
  }, [historyFuture, currentSnapshot]);

  const handleResetWorkspaceOrder = useCallback(() => {
    if (sourceOrder.length === 0) return;
    const restoredPages: WorkspacePage[] = [];
    const restoredAttachments: PdfAttachmentItem[] = [];

    for (const docId of sourceOrder) {
      const basePages = sourceInitialPages[docId] ?? [];
      restoredPages.push(
        ...basePages.map((p) => ({ ...p, id: generateId(), rotation: 0 as RotationAngle }))
      );
      const baseAtts = sourceInitialAttachments[docId] ?? [];
      restoredAttachments.push(...baseAtts.map((a) => ({ ...a })));
    }

    pushHistoryAndApply({
      pages: restoredPages,
      attachments: restoredAttachments,
    });
    setSelectedPageIds(new Set());
    setLastSelectedIndex(null);
    toast.success("Susunan halaman direset ke kondisi awal dokumen");
  }, [
    sourceOrder,
    sourceInitialPages,
    sourceInitialAttachments,
    pushHistoryAndApply,
  ]);

  const handleClearAll = useCallback(async () => {
    setIsClearConfirmOpen(false);
    await disposeAllPdfJsDocuments();
    setSourceDocs({});
    setSourceInitialPages({});
    setSourceInitialAttachments({});
    setSourceOrder([]);
    setPages([]);
    setAttachments([]);
    setHistoryPast([]);
    setHistoryFuture([]);
    setSelectedPageIds(new Set());
    setLastSelectedIndex(null);
    setExportFileName("dokumen-pdf.pdf");
    setErrorBanner(null);
    colorCounterRef.current = 0;
    toast.info("Workspace PDF dikosongkan");
  }, []);

  // --- Load & Add PDF Files ---
  const handleAddPdfFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const incoming = Array.from(fileList);
      if (incoming.length === 0) return;

      setIsLoadingFiles(true);
      setErrorBanner(null);
      setProgress({
        percent: 5,
        label: `Memuat ${incoming.length} file PDF...`,
      });

      const loadedResults = [];
      const errors: string[] = [];

      for (let i = 0; i < incoming.length; i++) {
        const file = incoming[i];
        const colorIdx = colorCounterRef.current;

        try {
          const result = await validateAndLoadPdfFile(file, colorIdx, (p) => {
            const overall = Math.round(
              ((i + p.percent / 100) / incoming.length) * 100
            );
            setProgress({
              percent: Math.min(99, Math.max(5, overall)),
              label: `[${i + 1}/${incoming.length}] ${p.label}`,
            });
          });
          colorCounterRef.current += 1;
          loadedResults.push(result);
        } catch (err: unknown) {
          const msg =
            err instanceof Error
              ? err.message
              : `Gagal memuat file "${file.name}".`;
          errors.push(msg);
        }
      }

      if (loadedResults.length > 0) {
        const newDocsMap: Record<string, SourcePdfDocument> = {};
        const newInitPagesMap: Record<string, WorkspacePage[]> = {};
        const newInitAttMap: Record<string, PdfAttachmentItem[]> = {};
        const newOrderIds: string[] = [];
        const newPages: WorkspacePage[] = [];
        const newAttachments: PdfAttachmentItem[] = [];

        for (const res of loadedResults) {
          newDocsMap[res.sourceDoc.id] = res.sourceDoc;
          newInitPagesMap[res.sourceDoc.id] = res.pages.map((p) => ({ ...p }));
          newInitAttMap[res.sourceDoc.id] = res.existingAttachments.map(
            (a) => ({ ...a })
          );
          newOrderIds.push(res.sourceDoc.id);
          newPages.push(...res.pages);
          newAttachments.push(...res.existingAttachments);
        }

        const wasEmpty = sourceOrder.length === 0 && pages.length === 0;

        setSourceDocs((prev) => ({ ...prev, ...newDocsMap }));
        setSourceInitialPages((prev) => ({ ...prev, ...newInitPagesMap }));
        setSourceInitialAttachments((prev) => ({ ...prev, ...newInitAttMap }));

        if (wasEmpty) {
          setSourceOrder(newOrderIds);
          setPages(newPages);
          setAttachments(newAttachments);
          setHistoryPast([]);
          setHistoryFuture([]);
          if (loadedResults.length === 1) {
            setExportFileName(
              ensurePdfExtension(
                `${stripPdfExtension(loadedResults[0].sourceDoc.fileName)}_modifile`
              )
            );
          } else {
            setExportFileName(
              `gabungan_${loadedResults.length}_dokumen.pdf`
            );
          }
        } else {
          pushHistoryAndApply({
            sourceOrder: [...sourceOrder, ...newOrderIds],
            pages: [...pages, ...newPages],
            attachments: [...attachments, ...newAttachments],
          });
        }

        const totalNewPages = newPages.length;
        toast.success(
          `${loadedResults.length} file PDF dimuat (${totalNewPages} halaman)`,
          {
            description:
              loadedResults.length === 1
                ? loadedResults[0].sourceDoc.fileName
                : "Siap digabung, diurutkan, diputar, atau dipecah.",
          }
        );
      }

      if (errors.length > 0) {
        const combined = errors.join(" ");
        setErrorBanner(combined);
        toast.error(
          errors.length === 1
            ? "File tidak dapat dimuat"
            : `${errors.length} file tidak dapat dimuat`,
          { description: errors[0] }
        );
      }

      setIsLoadingFiles(false);
      setProgress(null);
    },
    [sourceOrder, pages, attachments, pushHistoryAndApply]
  );

  // --- Selection Handlers ---
  const handleToggleSelect = useCallback(
    (pageId: string, shiftKey: boolean) => {
      const clickedIdx = pages.findIndex((p) => p.id === pageId);
      if (clickedIdx === -1) return;

      setSelectedPageIds((prev) => {
        const next = new Set(prev);
        if (shiftKey && lastSelectedIndex !== null) {
          const start = Math.min(lastSelectedIndex, clickedIdx);
          const end = Math.max(lastSelectedIndex, clickedIdx);
          for (let i = start; i <= end; i++) {
            next.add(pages[i].id);
          }
        } else if (next.has(pageId)) {
          next.delete(pageId);
        } else {
          next.add(pageId);
        }
        return next;
      });
      setLastSelectedIndex(clickedIdx);
    },
    [pages, lastSelectedIndex]
  );

  const handleToggleSelectAll = useCallback(() => {
    if (allSelected) {
      setSelectedPageIds(new Set());
    } else {
      setSelectedPageIds(new Set(pages.map((p) => p.id)));
    }
  }, [allSelected, pages]);

  const handleInvertSelection = useCallback(() => {
    setSelectedPageIds((prev) => {
      const next = new Set<string>();
      for (const p of pages) {
        if (!prev.has(p.id)) next.add(p.id);
      }
      return next;
    });
  }, [pages]);

  // --- Page Manipulations: Rotate, Delete, Reorder ---
  const handleRotateSingle = useCallback(
    (pageId: string, delta: RotationAngle) => {
      pushHistoryAndApply({
        pages: pages.map((p) =>
          p.id === pageId
            ? { ...p, rotation: normalizeRotation(p.rotation + delta) }
            : p
        ),
      });
    },
    [pages, pushHistoryAndApply]
  );

  const handleRotateSelected = useCallback(
    (delta: RotationAngle) => {
      if (selectedPageIds.size === 0) return;
      pushHistoryAndApply({
        pages: pages.map((p) =>
          selectedPageIds.has(p.id)
            ? { ...p, rotation: normalizeRotation(p.rotation + delta) }
            : p
        ),
      });
      toast.success(
        `${selectedPageIds.size} halaman diputar ${delta === 270 ? "270° (-90°)" : `${delta}°`}`
      );
    },
    [pages, selectedPageIds, pushHistoryAndApply]
  );

  const handleDeleteSingle = useCallback(
    (pageId: string) => {
      pushHistoryAndApply({
        pages: pages.filter((p) => p.id !== pageId),
      });
      setSelectedPageIds((prev) => {
        if (!prev.has(pageId)) return prev;
        const next = new Set(prev);
        next.delete(pageId);
        return next;
      });
    },
    [pages, pushHistoryAndApply]
  );

  const handleDeleteSelected = useCallback(() => {
    if (selectedPageIds.size === 0) return;
    const count = selectedPageIds.size;
    pushHistoryAndApply({
      pages: pages.filter((p) => !selectedPageIds.has(p.id)),
    });
    setSelectedPageIds(new Set());
    setLastSelectedIndex(null);
    toast.success(`${count} halaman dihapus dari workspace`, {
      description: "Gunakan tombol Undo (Ctrl+Z) jika ingin mengembalikannya.",
    });
  }, [pages, selectedPageIds, pushHistoryAndApply]);

  const handleMoveSingleTo = useCallback(
    (pageId: string, targetIndex: number) => {
      const currentIndex = pages.findIndex((p) => p.id === pageId);
      if (
        currentIndex === -1 ||
        targetIndex < 0 ||
        targetIndex >= pages.length ||
        currentIndex === targetIndex
      ) {
        return;
      }
      const nextPages = [...pages];
      const [moved] = nextPages.splice(currentIndex, 1);
      nextPages.splice(targetIndex, 0, moved);
      pushHistoryAndApply({ pages: nextPages });
    },
    [pages, pushHistoryAndApply]
  );

  const handleMoveSelectedToEdge = useCallback(
    (edge: "start" | "end") => {
      if (selectedPageIds.size === 0) return;
      const selected = pages.filter((p) => selectedPageIds.has(p.id));
      const remaining = pages.filter((p) => !selectedPageIds.has(p.id));
      const nextPages =
        edge === "start"
          ? [...selected, ...remaining]
          : [...remaining, ...selected];
      pushHistoryAndApply({ pages: nextPages });
      toast.success(
        `${selected.length} halaman dipindahkan ke ${edge === "start" ? "awal" : "akhir"} dokumen`
      );
    },
    [pages, selectedPageIds, pushHistoryAndApply]
  );

  // --- Thumbnail Drag-and-Drop Reordering (supports single & multi-selected block drag) ---
  const handleCardDragStart = useCallback(
    (e: React.DragEvent<HTMLDivElement>, pageId: string) => {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData(INTERNAL_DRAG_MIME, pageId);
      setDraggedPageId(pageId);
    },
    []
  );

  const handleCardDragOver = useCallback(
    (e: React.DragEvent<HTMLDivElement>, index: number) => {
      if (!draggedPageId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      const rect = e.currentTarget.getBoundingClientRect();
      const position: "before" | "after" =
        e.clientX < rect.left + rect.width / 2 ? "before" : "after";
      setDropTarget((prev) =>
        prev?.index === index && prev.position === position
          ? prev
          : { index, position }
      );
    },
    [draggedPageId]
  );

  const handleCardDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>, targetIndex: number) => {
      if (!draggedPageId) return;
      e.preventDefault();
      e.stopPropagation();

      const rect = e.currentTarget.getBoundingClientRect();
      const position: "before" | "after" =
        e.clientX < rect.left + rect.width / 2 ? "before" : "after";

      const isMultiDrag =
        selectedPageIds.has(draggedPageId) && selectedPageIds.size > 1;
      const movingIds = isMultiDrag
        ? selectedPageIds
        : new Set([draggedPageId]);

      const targetPage = pages[targetIndex];
      if (!targetPage || movingIds.has(targetPage.id)) {
        setDraggedPageId(null);
        setDropTarget(null);
        return;
      }

      const movingPages = pages.filter((p) => movingIds.has(p.id));
      const remaining = pages.filter((p) => !movingIds.has(p.id));
      const targetIdxInRemaining = remaining.findIndex(
        (p) => p.id === targetPage.id
      );

      if (targetIdxInRemaining !== -1) {
        const insertAt =
          position === "before"
            ? targetIdxInRemaining
            : targetIdxInRemaining + 1;
        remaining.splice(insertAt, 0, ...movingPages);
        pushHistoryAndApply({ pages: remaining });
      }

      setDraggedPageId(null);
      setDropTarget(null);
    },
    [draggedPageId, selectedPageIds, pages, pushHistoryAndApply]
  );

  const handleCardDragEnd = useCallback(() => {
    setDraggedPageId(null);
    setDropTarget(null);
  }, []);

  // --- Merge File Order Operations ---
  const handleApplyFileOrderToGrid = useCallback(
    (orderedDocIds: string[]) => {
      const byDoc = new Map<string, WorkspacePage[]>();
      const blankPages: WorkspacePage[] = [];

      for (const p of pages) {
        if (p.kind === "pdf" && p.sourceDocId) {
          const list = byDoc.get(p.sourceDocId) ?? [];
          list.push(p);
          byDoc.set(p.sourceDocId, list);
        } else {
          blankPages.push(p);
        }
      }

      const reordered: WorkspacePage[] = [];
      for (const docId of orderedDocIds) {
        const list = byDoc.get(docId);
        if (list) reordered.push(...list);
      }
      // Keep any blank pages at the end so nothing is silently lost
      reordered.push(...blankPages);

      pushHistoryAndApply({
        sourceOrder: orderedDocIds,
        pages: reordered,
      });
      toast.success("Urutan grid halaman disusun sesuai urutan file");
    },
    [pages, pushHistoryAndApply]
  );

  const handleQuickShiftFileOrder = useCallback(
    (index: number, direction: -1 | 1) => {
      const target = index + direction;
      if (target < 0 || target >= sourceOrder.length) return;
      const nextOrder = [...sourceOrder];
      const [moved] = nextOrder.splice(index, 1);
      nextOrder.splice(target, 0, moved);
      handleApplyFileOrderToGrid(nextOrder);
    },
    [sourceOrder, handleApplyFileOrderToGrid]
  );

  const handleRemoveSourceDoc = useCallback(
    (docId: string) => {
      const doc = sourceDocs[docId];
      const nextOrder = sourceOrder.filter((id) => id !== docId);
      const nextPages = pages.filter((p) => p.sourceDocId !== docId);

      pushHistoryAndApply({
        sourceOrder: nextOrder,
        pages: nextPages,
      });
      setSelectedPageIds((prev) => {
        const valid = new Set(nextPages.map((p) => p.id));
        const next = new Set<string>();
        prev.forEach((id) => {
          if (valid.has(id)) next.add(id);
        });
        return next;
      });
      if (doc) {
        toast.info(`File "${doc.fileName}" dihapus dari susunan aktif`);
      }
    },
    [sourceDocs, sourceOrder, pages, pushHistoryAndApply]
  );

  const handleMergeAndDownload = useCallback(
    async (orderedDocIds: string[]) => {
      // Build page list in that exact file order (preserving existing rotations & deletions)
      const byDoc = new Map<string, WorkspacePage[]>();
      const blankPages: WorkspacePage[] = [];
      for (const p of pages) {
        if (p.kind === "pdf" && p.sourceDocId) {
          const list = byDoc.get(p.sourceDocId) ?? [];
          list.push(p);
          byDoc.set(p.sourceDocId, list);
        } else {
          blankPages.push(p);
        }
      }
      const orderedPages: WorkspacePage[] = [];
      for (const docId of orderedDocIds) {
        const list = byDoc.get(docId);
        if (list) orderedPages.push(...list);
      }
      orderedPages.push(...blankPages);

      if (orderedPages.length === 0) return;

      setIsExporting(true);
      setProgress({ percent: 5, label: "Menggabungkan dokumen PDF..." });
      try {
        const bytes = await buildPdfFromWorkspacePages(
          orderedPages,
          sourceDocs,
          attachments,
          (p) => setProgress(p)
        );
        const finalName = ensurePdfExtension(
          exportFileName.trim() || `gabungan_${orderedDocIds.length}_pdf`
        );
        await downloadPdfBytes(bytes, finalName);
        pushHistoryAndApply({
          sourceOrder: orderedDocIds,
          pages: orderedPages,
        });
        setIsMergeModalOpen(false);
        toast.success("PDF berhasil digabungkan & diunduh", {
          description: `${finalName} (${orderedPages.length} halaman)`,
        });
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : "Gagal menggabungkan PDF.";
        setErrorBanner(msg);
        toast.error("Gagal menggabungkan PDF", { description: msg });
      } finally {
        setIsExporting(false);
        setProgress(null);
      }
    },
    [pages, sourceDocs, attachments, exportFileName, pushHistoryAndApply]
  );

  // --- Insert Operations ---
  const handleInsertBlankPages = useCallback(
    ({
      insertIndex,
      count,
      width,
      height,
      paperLabel,
    }: {
      insertIndex: number;
      count: number;
      width: number;
      height: number;
      paperLabel: string;
    }) => {
      const blanks: WorkspacePage[] = Array.from({ length: count }, () => ({
        id: generateId(),
        kind: "blank",
        sourceFileName: "Halaman Kosong",
        rotation: 0,
        baseRotation: 0,
        width,
        height,
        paperLabel,
      }));
      const nextPages = [...pages];
      nextPages.splice(insertIndex, 0, ...blanks);
      pushHistoryAndApply({ pages: nextPages });
      toast.success(
        `${count} halaman kosong (${paperLabel}) disisipkan di posisi #${insertIndex + 1}`
      );
    },
    [pages, pushHistoryAndApply]
  );

  const handleQuickInsertBlankAround = useCallback(
    (pageId: string, position: "before" | "after") => {
      const idx = pages.findIndex((p) => p.id === pageId);
      if (idx === -1) return;
      const ref = pages[idx];
      const isRotated = ref.rotation === 90 || ref.rotation === 270;
      const width = isRotated ? ref.height : ref.width;
      const height = isRotated ? ref.width : ref.height;
      handleInsertBlankPages({
        insertIndex: position === "before" ? idx : idx + 1,
        count: 1,
        width,
        height,
        paperLabel: ref.paperLabel,
      });
    },
    [pages, handleInsertBlankPages]
  );

  const handleInsertExternalPdfPages = useCallback(
    ({
      sourceDoc,
      pagesToInsert,
      insertIndex,
      existingAttachments,
    }: {
      sourceDoc: SourcePdfDocument;
      pagesToInsert: WorkspacePage[];
      insertIndex: number;
      existingAttachments: PdfAttachmentItem[];
    }) => {
      colorCounterRef.current += 1;
      setSourceDocs((prev) => ({ ...prev, [sourceDoc.id]: sourceDoc }));
      setSourceInitialPages((prev) => ({
        ...prev,
        [sourceDoc.id]: pagesToInsert.map((p) => ({ ...p })),
      }));
      setSourceInitialAttachments((prev) => ({
        ...prev,
        [sourceDoc.id]: existingAttachments.map((a) => ({ ...a })),
      }));

      const nextPages = [...pages];
      nextPages.splice(insertIndex, 0, ...pagesToInsert);

      pushHistoryAndApply({
        sourceOrder: [...sourceOrder, sourceDoc.id],
        pages: nextPages,
        attachments: [...attachments, ...existingAttachments],
      });

      toast.success(
        `${pagesToInsert.length} halaman dari "${sourceDoc.fileName}" disisipkan di posisi #${insertIndex + 1}`
      );
    },
    [pages, sourceOrder, attachments, pushHistoryAndApply]
  );

  const handleAddAttachments = useCallback(
    (items: PdfAttachmentItem[]) => {
      pushHistoryAndApply({
        attachments: [...attachments, ...items],
      });
    },
    [attachments, pushHistoryAndApply]
  );

  const handleRemoveAttachment = useCallback(
    (attachmentId: string) => {
      pushHistoryAndApply({
        attachments: attachments.filter((a) => a.id !== attachmentId),
      });
      toast.info("Lampiran dihapus dari daftar ekspor");
    },
    [attachments, pushHistoryAndApply]
  );

  // --- Quick Extract (Immediate download without removing from workspace) ---
  const handleQuickExtractSelected = useCallback(async () => {
    if (selectedOrderedPages.length === 0) {
      setIsExtractModalOpen(true);
      return;
    }

    setIsExtractingQuick(true);
    setProgress({
      percent: 5,
      label: `Mengekstrak ${selectedOrderedPages.length} halaman terpilih...`,
    });
    try {
      const selectedIndices: number[] = [];
      pages.forEach((p, idx) => {
        if (selectedPageIds.has(p.id)) selectedIndices.push(idx);
      });
      const compactRange = formatPageIndicesCompact(selectedIndices);
      const safeBase = sanitizeFileName(
        stripPdfExtension(exportFileName || "dokumen")
      );
      const outName = ensurePdfExtension(
        `${safeBase}_ekstrak_hal-${sanitizeFileName(compactRange)}`
      );

      const bytes = await buildPdfFromWorkspacePages(
        selectedOrderedPages,
        sourceDocs,
        [],
        (p) => setProgress(p)
      );
      await downloadPdfBytes(bytes, outName);
      toast.success(
        `${selectedOrderedPages.length} halaman berhasil diekstrak`,
        {
          description: `Diunduh sebagai "${outName}". Halaman tetap utuh di workspace.`,
        }
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Gagal mengekstrak halaman.";
      setErrorBanner(msg);
      toast.error("Gagal mengekstrak PDF", { description: msg });
    } finally {
      setIsExtractingQuick(false);
      setProgress(null);
    }
  }, [selectedOrderedPages, pages, selectedPageIds, exportFileName, sourceDocs]);

  const handleExtractSinglePage = useCallback(
    async (page: WorkspacePage, index: number) => {
      setIsExtractingQuick(true);
      setProgress({
        percent: 10,
        label: `Mengekstrak halaman ${index + 1}...`,
      });
      try {
        const safeBase = sanitizeFileName(
          stripPdfExtension(exportFileName || "dokumen")
        );
        const outName = ensurePdfExtension(`${safeBase}_hal-${index + 1}`);
        const bytes = await buildPdfFromWorkspacePages(
          [page],
          sourceDocs,
          [],
          (p) => setProgress(p)
        );
        await downloadPdfBytes(bytes, outName);
        toast.success(`Halaman ${index + 1} berhasil diekstrak`, {
          description: `Diunduh sebagai "${outName}".`,
        });
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : "Gagal mengekstrak halaman.";
        toast.error("Gagal mengekstrak halaman", { description: msg });
      } finally {
        setIsExtractingQuick(false);
        setProgress(null);
      }
    },
    [exportFileName, sourceDocs]
  );

  // --- Export / Download Final PDF ---
  const handleExportPdf = useCallback(async () => {
    if (pages.length === 0) return;

    setIsExporting(true);
    setErrorBanner(null);
    setProgress({ percent: 5, label: "Memulai ekspor PDF akhir..." });

    try {
      const bytes = await buildPdfFromWorkspacePages(
        pages,
        sourceDocs,
        attachments,
        (p) => setProgress(p)
      );
      const finalName = ensurePdfExtension(
        exportFileName.trim() || "dokumen-pdf"
      );
      await downloadPdfBytes(bytes, finalName);
      toast.success("PDF berhasil diekspor & diunduh", {
        description: `${finalName} · ${pages.length} halaman${
          attachments.length > 0 ? ` · ${attachments.length} lampiran` : ""
        }`,
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Gagal mengekspor dokumen PDF.";
      setErrorBanner(msg);
      toast.error("Gagal mengekspor PDF", { description: msg });
    } finally {
      setIsExporting(false);
      setProgress(null);
    }
  }, [pages, sourceDocs, attachments, exportFileName]);

  // --- Global Keyboard Shortcuts inside PDF Workspace ---
  useEffect(() => {
    const anyModalOpen =
      previewPageIndex !== null ||
      isMergeModalOpen ||
      isSplitModalOpen ||
      insertModalState.open ||
      isExtractModalOpen ||
      isClearConfirmOpen;

    if (anyModalOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        if (isEditable) return;
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        if (isEditable) return;
        e.preventDefault();
        handleRedo();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") {
        if (isEditable || pages.length === 0) return;
        e.preventDefault();
        setSelectedPageIds(new Set(pages.map((p) => p.id)));
        return;
      }

      if (e.key === "Escape" && selectedPageIds.size > 0) {
        setSelectedPageIds(new Set());
        return;
      }

      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        !isEditable &&
        selectedPageIds.size > 0
      ) {
        e.preventDefault();
        handleDeleteSelected();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    previewPageIndex,
    isMergeModalOpen,
    isSplitModalOpen,
    insertModalState.open,
    isExtractModalOpen,
    isClearConfirmOpen,
    pages,
    selectedPageIds,
    handleUndo,
    handleRedo,
    handleDeleteSelected,
  ]);

  // --- Workspace-level External File Drag & Drop ---
  const isExternalFilesEvent = (e: React.DragEvent): boolean => {
    return (
      !draggedPageId &&
      Array.from(e.dataTransfer.types).includes("Files")
    );
  };

  const handleWorkspaceDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    if (!isExternalFilesEvent(e)) return;
    e.preventDefault();
    externalDragDepthRef.current += 1;
    setIsExternalFileDrag(true);
  };

  const handleWorkspaceDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!isExternalFilesEvent(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };

  const handleWorkspaceDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!isExternalFilesEvent(e)) return;
    e.preventDefault();
    externalDragDepthRef.current = Math.max(
      0,
      externalDragDepthRef.current - 1
    );
    if (externalDragDepthRef.current === 0) {
      setIsExternalFileDrag(false);
    }
  };

  const handleWorkspaceDrop = (e: React.DragEvent<HTMLDivElement>) => {
    if (!isExternalFilesEvent(e)) return;
    e.preventDefault();
    externalDragDepthRef.current = 0;
    setIsExternalFileDrag(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleAddPdfFiles(e.dataTransfer.files);
    }
  };

  const openPreviewById = useCallback(
    (pageId: string) => {
      const idx = pages.findIndex((p) => p.id === pageId);
      if (idx >= 0) setPreviewPageIndex(idx);
    },
    [pages]
  );

  return (
    <div
      className="relative flex min-h-full flex-col bg-slate-50"
      onDragEnter={handleWorkspaceDragEnter}
      onDragOver={handleWorkspaceDragOver}
      onDragLeave={handleWorkspaceDragLeave}
      onDrop={handleWorkspaceDrop}
    >
      {/* Hidden Multi-PDF File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        multiple
        className="sr-only"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleAddPdfFiles(e.target.files);
            e.target.value = "";
          }
        }}
      />

      {/* External File Drag-and-Drop Overlay */}
      {isExternalFileDrag && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-indigo-950/25 p-6 backdrop-blur-[2px]">
          <div className="flex max-w-md flex-col items-center rounded-2xl border-2 border-dashed border-indigo-500 bg-white px-10 py-8 text-center shadow-2xl">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <UploadCloud className="h-7 w-7" />
            </div>
            <p className="text-base font-bold text-slate-900">
              Lepaskan file PDF di sini
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {hasLoadedDocs
                ? "Halaman PDF akan langsung ditambahkan ke workspace untuk digabungkan."
                : "Satu atau beberapa file .pdf dapat diunggah sekaligus."}
            </p>
          </div>
        </div>
      )}

      {/* EMPTY STATE */}
      {!hasLoadedDocs && pages.length === 0 ? (
        <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
          {/* Hero Header */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                  <FileStack className="h-4.5 w-4.5" />
                </span>
                <h2 className="text-xl font-bold tracking-tight text-slate-900">
                  Workspace Kelola PDF
                </h2>
              </div>
              <p className="max-w-2xl text-sm text-slate-500">
                Gabungkan beberapa PDF, pecah berdasarkan rentang/interval/bookmark,
                susun ulang halaman dengan drag-and-drop, putar orientasi, sisipkan
                halaman atau lampiran, dan ekstrak halaman — semua langsung di
                browser Anda.
              </p>
            </div>
            <Badge
              variant="success"
              className="shrink-0 self-start px-3 py-1 sm:self-center"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              100% Lokal &amp; Privat
            </Badge>
          </div>

          {/* Progress Banner while Loading */}
          {progress && (
            <div className="space-y-2 rounded-2xl border border-indigo-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold text-indigo-900">
                <span className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                  {progress.label}
                </span>
                <span className="font-mono">{progress.percent}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-indigo-100">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all duration-150"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>
          )}

          {/* Error Banner */}
          {errorBanner && (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-red-600" />
                <span>{errorBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                aria-label="Tutup pesan error"
                className="rounded-md p-1 text-red-500 hover:bg-red-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Main Drag-and-Drop Upload Zone */}
          <Card className="overflow-hidden border-slate-200/80">
            <CardContent className="p-6 sm:p-8">
              <div
                role="button"
                tabIndex={0}
                onClick={() => !isBusy && fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if ((e.key === "Enter" || e.key === " ") && !isBusy) {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={cn(
                  "flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-14 text-center transition-all cursor-pointer",
                  "border-slate-200 bg-slate-50/70 hover:border-indigo-400 hover:bg-indigo-50/35",
                  isBusy && "pointer-events-none opacity-65"
                )}
              >
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-indigo-600 shadow-sm ring-1 ring-slate-200/80">
                  {isLoadingFiles ? (
                    <Loader2 className="h-7 w-7 animate-spin" />
                  ) : (
                    <UploadCloud className="h-7 w-7" />
                  )}
                </div>

                <h3 className="text-base font-bold text-slate-900 sm:text-lg">
                  Tarik &amp; lepaskan file PDF di sini
                </h3>
                <p className="mt-1.5 max-w-md text-sm text-slate-500">
                  Pilih satu atau beberapa file{" "}
                  <code className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-xs text-slate-800">
                    .pdf
                  </code>{" "}
                  sekaligus untuk mulai menyusun, menggabungkan, memecah, atau
                  memodifikasi halaman.
                </p>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <Button
                    type="button"
                    size="lg"
                    disabled={isBusy}
                    onClick={(e) => {
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                    className="shadow-sm shadow-indigo-600/25"
                  >
                    <UploadCloud className="h-4.5 w-4.5" />
                    Pilih File PDF
                  </Button>
                </div>

                <p className="mt-4 text-xs text-slate-400">
                  Seluruh pemrosesan dilakukan di browser (client-side) — dokumen
                  rahasia Anda tidak pernah dikirim ke server.
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Feature Overview Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Layers,
                title: "Merge & Urutan File",
                desc: "Gabungkan banyak PDF dan atur urutan file sebelum maupun sesudah dimuat ke grid.",
                color: "bg-indigo-50 text-indigo-600",
              },
              {
                icon: Scissors,
                title: "Split Fleksibel",
                desc: "Pecah dokumen berdasarkan rentang kustom, interval tiap N halaman, atau bookmark/outline.",
                color: "bg-emerald-50 text-emerald-600",
              },
              {
                icon: RotateCw,
                title: "Reorder, Rotate & Hapus",
                desc: "Tarik thumbnail untuk menyusun ulang, putar 90°/180°/270°, dan hapus halaman massal.",
                color: "bg-amber-50 text-amber-600",
              },
              {
                icon: FileOutput,
                title: "Insert & Extract",
                desc: "Sisipkan halaman kosong, halaman PDF lain, atau lampiran; ekstrak halaman tanpa menghapus.",
                color: "bg-sky-50 text-sky-600",
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                >
                  <div
                    className={cn(
                      "mb-2.5 flex h-9 w-9 items-center justify-center rounded-lg",
                      feat.color
                    )}
                  >
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    {feat.title}
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    {feat.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* ACTIVE WORKSPACE */
        <div className="flex flex-1 flex-col">
          {/* Top Sticky Workspace Toolbar */}
          <div className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 backdrop-blur-xs">
            {/* Row 1: Output Filename + History + Primary Export */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
                <div className="flex min-w-[210px] max-w-[340px] flex-1 items-center gap-1.5">
                  <label htmlFor="pdf-export-filename" className="sr-only">
                    Nama file PDF hasil ekspor
                  </label>
                  <div className="relative flex-1">
                    <Input
                      id="pdf-export-filename"
                      value={exportFileName}
                      onChange={(e) => setExportFileName(e.target.value)}
                      placeholder="Nama file hasil ekspor.pdf"
                      className="h-9 pr-12 font-medium"
                    />
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500">
                      .pdf
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="default" className="tabular-nums">
                    {pages.length} halaman
                  </Badge>
                  <Badge variant="secondary" className="tabular-nums">
                    {sourceOrder.length} file
                  </Badge>
                  {workspaceBookmarks.length > 0 && (
                    <Badge variant="outline" className="gap-1 text-indigo-700">
                      <Bookmark className="h-3 w-3" />
                      {workspaceBookmarks.length} bookmark
                    </Badge>
                  )}
                  {attachments.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setInsertModalState({ open: true, tab: "attachment" })
                      }
                      className="cursor-pointer"
                    >
                      <Badge
                        variant="success"
                        className="gap-1 hover:bg-emerald-100"
                      >
                        <Paperclip className="h-3 w-3" />
                        {attachments.length} lampiran
                      </Badge>
                    </button>
                  )}
                </div>
              </div>

              {/* Right: Undo/Redo/Reset & Primary Export */}
              <div className="flex flex-wrap items-center gap-1.5">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={historyPast.length === 0 || isBusy}
                      onClick={handleUndo}
                      aria-label="Undo perubahan terakhir"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Undo</span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Batalkan perubahan (Ctrl+Z)</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      disabled={historyFuture.length === 0 || isBusy}
                      onClick={handleRedo}
                      aria-label="Redo perubahan"
                    >
                      <Redo2 className="h-3.5 w-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Ulangi perubahan (Ctrl+Y)</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={sourceOrder.length === 0 || isBusy}
                      onClick={handleResetWorkspaceOrder}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Reset</span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    Kembalikan susunan &amp; rotasi halaman ke kondisi awal
                  </TooltipContent>
                </Tooltip>

                <Button
                  type="button"
                  disabled={pages.length === 0 || isBusy}
                  onClick={() => void handleExportPdf()}
                  className="shadow-sm shadow-indigo-600/20"
                >
                  {isExporting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Mengekspor...</span>
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" />
                      <span>Export / Download PDF</span>
                    </>
                  )}
                </Button>
              </div>
            </div>

            {/* Row 2: PDF Tool Modules Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-2 sm:px-6">
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => fileInputRef.current?.click()}
                  className="bg-white"
                >
                  <UploadCloud className="h-3.5 w-3.5 text-indigo-600" />
                  Tambah PDF
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => setIsMergeModalOpen(true)}
                  className="bg-white"
                >
                  <Layers className="h-3.5 w-3.5 text-indigo-600" />
                  Merge &amp; Urutan File
                  <span className="rounded bg-indigo-50 px-1.5 py-0.2 font-mono text-[10px] font-semibold text-indigo-700">
                    {sourceOrder.length}
                  </span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pages.length === 0 || isBusy}
                  onClick={() => setIsSplitModalOpen(true)}
                  className="bg-white"
                >
                  <Scissors className="h-3.5 w-3.5 text-indigo-600" />
                  Split PDF
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isBusy}
                  onClick={() =>
                    setInsertModalState({ open: true, tab: "blank" })
                  }
                  className="bg-white"
                >
                  <FilePlus2 className="h-3.5 w-3.5 text-indigo-600" />
                  Sisipkan Halaman / PDF
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isBusy}
                  onClick={() =>
                    setInsertModalState({ open: true, tab: "attachment" })
                  }
                  className="bg-white"
                >
                  <Paperclip className="h-3.5 w-3.5 text-indigo-600" />
                  Lampiran
                  {attachments.length > 0 && (
                    <span className="rounded bg-emerald-50 px-1.5 py-0.2 font-mono text-[10px] font-semibold text-emerald-700">
                      {attachments.length}
                    </span>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pages.length === 0 || isBusy}
                  onClick={() => setIsExtractModalOpen(true)}
                  className="bg-white"
                >
                  <FileOutput className="h-3.5 w-3.5 text-emerald-600" />
                  Ekstrak...
                </Button>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isBusy}
                onClick={() => setIsClearConfirmOpen(true)}
                className="text-slate-500 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Kosongkan
              </Button>
            </div>

            {/* Row 3: Selection & Bulk Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 bg-white px-4 py-2 sm:px-6">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={
                    allSelected ? true : someSelected ? "mixed" : false
                  }
                  disabled={pages.length === 0}
                  onClick={handleToggleSelectAll}
                  className="flex items-center gap-2 text-xs font-semibold text-slate-700 hover:text-indigo-700 disabled:opacity-40 cursor-pointer"
                >
                  <span
                    className={cn(
                      "flex h-4.5 w-4.5 items-center justify-center rounded border transition-colors",
                      allSelected || someSelected
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-slate-300 bg-white text-transparent"
                    )}
                  >
                    {allSelected ? (
                      <Check className="h-3 w-3 stroke-[3]" />
                    ) : someSelected ? (
                      <Minus className="h-3 w-3 stroke-[3]" />
                    ) : null}
                  </span>
                  <span>
                    {selectedCount > 0
                      ? `${selectedCount} dari ${pages.length} halaman dipilih`
                      : "Pilih Semua"}
                  </span>
                </button>

                {pages.length > 0 && (
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <span>•</span>
                    <button
                      type="button"
                      onClick={handleInvertSelection}
                      className="font-medium text-slate-600 hover:text-indigo-600 cursor-pointer"
                    >
                      Balik Pilihan
                    </button>
                    {selectedCount > 0 && (
                      <>
                        <span>•</span>
                        <button
                          type="button"
                          onClick={() => setSelectedPageIds(new Set())}
                          className="font-medium text-slate-600 hover:text-indigo-600 cursor-pointer"
                        >
                          Batal Pilih
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Bulk Controls for Selected Pages */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="hidden text-[11px] font-medium text-slate-400 xl:inline">
                  Aksi massal:
                </span>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={selectedCount === 0 || isBusy}
                  onClick={() => handleRotateSelected(270)}
                  title="Putar halaman terpilih 270° (-90° berlawanan jarum jam)"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>270°</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={selectedCount === 0 || isBusy}
                  onClick={() => handleRotateSelected(90)}
                  title="Putar halaman terpilih 90° searah jarum jam"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  <span>90°</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={selectedCount === 0 || isBusy}
                  onClick={() => handleRotateSelected(180)}
                  title="Putar halaman terpilih 180°"
                >
                  <span>180°</span>
                </Button>

                <div className="mx-0.5 hidden h-5 w-px bg-slate-200 sm:block" />

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={selectedCount === 0 || isBusy}
                  onClick={() => handleMoveSelectedToEdge("start")}
                  title="Pindahkan halaman terpilih ke awal dokumen"
                >
                  <ChevronsLeft className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Ke Awal</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={selectedCount === 0 || isBusy}
                  onClick={() => handleMoveSelectedToEdge("end")}
                  title="Pindahkan halaman terpilih ke akhir dokumen"
                >
                  <ChevronsRight className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Ke Akhir</span>
                </Button>

                <Button
                  type="button"
                  variant="soft"
                  size="sm"
                  disabled={selectedCount === 0 || isBusy}
                  onClick={() => void handleQuickExtractSelected()}
                  title="Ekstrak & langsung unduh halaman terpilih tanpa menghapus dari workspace"
                >
                  {isExtractingQuick ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileOutput className="h-3.5 w-3.5" />
                  )}
                  <span>
                    Ekstrak{selectedCount > 0 ? ` (${selectedCount})` : ""}
                  </span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={selectedCount === 0 || isBusy}
                  onClick={handleDeleteSelected}
                  className="border-red-200/90 text-red-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>
                    Hapus{selectedCount > 0 ? ` (${selectedCount})` : ""}
                  </span>
                </Button>
              </div>
            </div>
          </div>

          {/* Main Workspace Canvas */}
          <div className="mx-auto w-full max-w-[1600px] flex-1 space-y-4 px-4 py-5 sm:px-6">
            {/* Progress Indicator */}
            {progress && (
              <div className="space-y-1.5 rounded-xl border border-indigo-200 bg-white p-3.5 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-indigo-900">
                  <span className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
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

            {/* Dismissible Error Banner */}
            {errorBanner && (
              <div
                role="alert"
                className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{errorBanner}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorBanner(null)}
                  aria-label="Tutup pesan error"
                  className="rounded p-0.5 text-red-500 hover:bg-red-100 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Loaded Source Files Strip (Quick Merge Order View) */}
            {sourceOrder.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Dokumen Sumber:
                </span>
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  {sourceOrder.map((docId, idx) => {
                    const doc = sourceDocs[docId];
                    if (!doc) return null;
                    const colorTheme =
                      SOURCE_FILE_COLORS[
                        doc.colorIndex % SOURCE_FILE_COLORS.length
                      ];
                    return (
                      <div
                        key={doc.id}
                        className="inline-flex max-w-[290px] items-center gap-1.5 rounded-lg border border-slate-200/90 bg-slate-50/90 px-2.5 py-1 text-xs"
                      >
                        <span
                          className={cn(
                            "h-2 w-2 shrink-0 rounded-full",
                            colorTheme.dot
                          )}
                        />
                        <span
                          className="truncate font-medium text-slate-800"
                          title={`${doc.fileName} (${formatFileSize(doc.fileSize)})`}
                        >
                          {doc.fileName}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-slate-400">
                          ({doc.pageCount}h)
                        </span>
                        {sourceOrder.length > 1 && (
                          <div className="ml-0.5 flex items-center gap-0.5 border-l border-slate-200 pl-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleQuickShiftFileOrder(idx, -1)}
                              aria-label={`Geser file ${doc.fileName} ke kiri`}
                              className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                            >
                              <ChevronLeft className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === sourceOrder.length - 1}
                              onClick={() => handleQuickShiftFileOrder(idx, 1)}
                              aria-label={`Geser file ${doc.fileName} ke kanan`}
                              className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                            >
                              <ChevronRight className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                <span className="hidden text-[11px] text-slate-400 lg:inline">
                  Tips: Tarik kartu untuk menyusun ulang · Shift+Klik pilih
                  rentang · Klik 2× untuk pratinjau
                </span>
              </div>
            )}

            {/* Thumbnail Grid (or Empty Pages Recovery Banner) */}
            {pages.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-white px-6 py-16 text-center">
                <p className="text-base font-semibold text-slate-800">
                  Semua halaman di workspace telah dihapus
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Anda dapat membatalkan penghapusan (Undo), mereset ke halaman
                  awal, atau mengunggah file PDF baru.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={historyPast.length === 0}
                    onClick={handleUndo}
                  >
                    <Undo2 className="h-4 w-4" />
                    Undo Terakhir
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleResetWorkspaceOrder}
                  >
                    <RotateCcw className="h-4 w-4" />
                    Reset Halaman Awal
                  </Button>
                  <Button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <UploadCloud className="h-4 w-4" />
                    Tambah PDF Baru
                  </Button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
                {pages.map((page, index) => (
                  <PageThumbnailCard
                    key={page.id}
                    page={page}
                    index={index}
                    totalPages={pages.length}
                    sourceDoc={
                      page.sourceDocId
                        ? sourceDocs[page.sourceDocId]
                        : undefined
                    }
                    isSelected={selectedPageIds.has(page.id)}
                    isDragging={
                      draggedPageId === page.id ||
                      Boolean(
                        draggedPageId &&
                          selectedPageIds.has(draggedPageId) &&
                          selectedPageIds.size > 1 &&
                          selectedPageIds.has(page.id)
                      )
                    }
                    dropPosition={
                      dropTarget?.index === index ? dropTarget.position : null
                    }
                    onToggleSelect={handleToggleSelect}
                    onPreview={openPreviewById}
                    onRotate={handleRotateSingle}
                    onDelete={handleDeleteSingle}
                    onMoveTo={handleMoveSingleTo}
                    onDragStart={handleCardDragStart}
                    onDragOver={handleCardDragOver}
                    onDrop={handleCardDrop}
                    onDragEnd={handleCardDragEnd}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* High-Res Page Preview & Zoom Modal */}
      <PagePreviewModal
        open={previewPageIndex !== null && Boolean(pages[previewPageIndex])}
        pages={pages}
        activePageIndex={previewPageIndex ?? 0}
        sourceDocs={sourceDocs}
        onClose={() => setPreviewPageIndex(null)}
        onNavigate={(nextIdx) => setPreviewPageIndex(nextIdx)}
        onRotate={handleRotateSingle}
        onInsertBlankAround={handleQuickInsertBlankAround}
        onExtractSingle={(p, idx) => void handleExtractSinglePage(p, idx)}
        onDelete={handleDeleteSingle}
      />

      {/* Merge & File Order Modal */}
      <MergeOrderModal
        open={isMergeModalOpen}
        sourceDocs={sourceDocs}
        sourceOrder={sourceOrder}
        pages={pages}
        isBusy={isBusy}
        onClose={() => setIsMergeModalOpen(false)}
        onAddFiles={handleAddPdfFiles}
        onRemoveSourceDoc={handleRemoveSourceDoc}
        onApplyOrderToWorkspace={handleApplyFileOrderToGrid}
        onMergeAndDownload={handleMergeAndDownload}
      />

      {/* Split PDF Modal (Range / Interval / Bookmark) */}
      <SplitPdfModal
        open={isSplitModalOpen}
        pages={pages}
        sourceDocs={sourceDocs}
        baseFileName={exportFileName}
        onClose={() => setIsSplitModalOpen(false)}
      />

      {/* Insert Modal (Blank / Other PDF / Attachments) */}
      <InsertPdfModal
        open={insertModalState.open}
        initialTab={insertModalState.tab}
        pages={pages}
        defaultReferencePageNumber={firstSelectedPageNumber}
        nextColorIndex={colorCounterRef.current}
        attachments={attachments}
        onClose={() => setInsertModalState((prev) => ({ ...prev, open: false }))}
        onInsertBlankPages={handleInsertBlankPages}
        onInsertExternalPdfPages={handleInsertExternalPdfPages}
        onAddAttachments={handleAddAttachments}
        onRemoveAttachment={handleRemoveAttachment}
      />

      {/* Extract Modal */}
      <ExtractPdfModal
        open={isExtractModalOpen}
        pages={pages}
        selectedPageIds={selectedPageIds}
        sourceDocs={sourceDocs}
        baseFileName={exportFileName}
        onClose={() => setIsExtractModalOpen(false)}
      />

      {/* Clear Workspace Confirmation Dialog */}
      <Dialog open={isClearConfirmOpen} onOpenChange={setIsClearConfirmOpen}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Kosongkan Workspace PDF?</DialogTitle>
            <DialogDescription>
              Seluruh file PDF yang dimuat, susunan halaman, rotasi, dan
              lampiran yang belum diekspor akan dihapus dari sesi ini.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsClearConfirmOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleClearAll()}
            >
              Ya, Kosongkan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
