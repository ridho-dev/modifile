import { sanitizeFileName } from "@/lib/utils";
import type {
  ResolvedWorkspaceBookmark,
  RotationAngle,
  SourcePdfDocument,
  SplitSegment,
  WorkspacePage,
} from "./types";

export function normalizeRotation(angle: number): RotationAngle {
  const normalized = ((Math.round(angle) % 360) + 360) % 360;
  if (normalized === 90 || normalized === 180 || normalized === 270) {
    return normalized;
  }
  return 0;
}

export function stripPdfExtension(fileName: string): string {
  return fileName.replace(/\.pdf$/i, "");
}

export function ensurePdfExtension(fileName: string): string {
  const cleaned = sanitizeFileName(stripPdfExtension(fileName));
  return `${cleaned}.pdf`;
}

/**
 * Formats a PDF page dimension (in points, 72pt = 1in) into a concise human label.
 */
export function formatPaperDimensionsLabel(
  widthPt: number,
  heightPt: number
): string {
  const w = Math.min(widthPt, heightPt);
  const h = Math.max(widthPt, heightPt);
  const isLandscape = widthPt > heightPt + 4;
  const orientation = isLandscape ? " Lanskap" : "";

  const near = (a: number, b: number, tol = 14) => Math.abs(a - b) <= tol;

  if (near(w, 595.28) && near(h, 841.89)) return `A4${orientation}`;
  if (near(w, 612) && near(h, 792)) return `Letter${orientation}`;
  if (near(w, 612) && near(h, 1008)) return `Legal${orientation}`;
  if ((near(w, 595.28) || near(w, 609.45) || near(w, 612)) && near(h, 935.43, 18)) {
    return `F4${orientation}`;
  }
  if (near(w, 419.53) && near(h, 595.28)) return `A5${orientation}`;
  if (near(w, 841.89) && near(h, 1190.55)) return `A3${orientation}`;

  const wMm = Math.round((widthPt * 25.4) / 72);
  const hMm = Math.round((heightPt * 25.4) / 72);
  return `${wMm}×${hMm} mm`;
}

/**
 * Turns a list of 0-based page indices into a compact 1-based range summary,
 * e.g. [0, 1, 2, 4, 7, 8] -> "1-3, 5, 8-9".
 */
export function formatPageIndicesCompact(indices0Based: number[]): string {
  if (indices0Based.length === 0) return "";
  const sorted = [...indices0Based].sort((a, b) => a - b);
  const parts: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    if (cur === prev) continue;
    if (cur === prev + 1) {
      prev = cur;
    } else {
      parts.push(start === prev ? `${start + 1}` : `${start + 1}-${prev + 1}`);
      start = cur;
      prev = cur;
    }
  }
  parts.push(start === prev ? `${start + 1}` : `${start + 1}-${prev + 1}`);
  return parts.join(", ");
}

export interface ParsedCustomRangesResult {
  segments: SplitSegment[];
  error: string | null;
}

/**
 * Parses custom split range syntax such as "1-3, 5, 8-12".
 * Each comma-separated (or newline-separated) token produces a distinct SplitSegment.
 * If `mergeIntoSingle` is true, combines all validated page indices into one segment.
 */
export function parseCustomSplitRanges(
  input: string,
  totalPages: number,
  baseName: string,
  options?: { mergeIntoSingle?: boolean }
): ParsedCustomRangesResult {
  if (totalPages <= 0) {
    return {
      segments: [],
      error: "Tidak ada halaman PDF di workspace untuk dipecah.",
    };
  }

  const trimmed = input.trim();
  if (!trimmed) {
    return {
      segments: [],
      error: "Masukkan rentang halaman terlebih dahulu (contoh: 1-3, 5, 8-12).",
    };
  }

  const rawTokens = trimmed
    .split(/[,;\n]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (rawTokens.length === 0) {
    return {
      segments: [],
      error: "Masukkan minimal satu nomor atau rentang halaman yang valid.",
    };
  }

  const safeBase = sanitizeFileName(stripPdfExtension(baseName || "dokumen"));
  const segments: SplitSegment[] = [];

  for (let idx = 0; idx < rawTokens.length; idx++) {
    const token = rawTokens[idx];
    const rangeMatch = /^(\d+)\s*-\s*(\d+)$/.exec(token);
    const singleMatch = /^(\d+)$/.exec(token);

    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);

      if (!Number.isInteger(start) || !Number.isInteger(end)) {
        return {
          segments: [],
          error: `Format rentang "${token}" tidak valid.`,
        };
      }
      if (start < 1 || end < 1) {
        return {
          segments: [],
          error: `Nomor halaman pada "${token}" harus dimulai dari 1.`,
        };
      }
      if (start > end) {
        return {
          segments: [],
          error: `Rentang "${token}" tidak valid: halaman awal (${start}) lebih besar daripada halaman akhir (${end}).`,
        };
      }
      if (end > totalPages) {
        return {
          segments: [],
          error: `Halaman ${end} pada "${token}" melebihi total halaman dokumen (${totalPages} halaman).`,
        };
      }

      const indices: number[] = [];
      for (let p = start; p <= end; p++) {
        indices.push(p - 1);
      }

      const label = start === end ? `Hal. ${start}` : `Hal. ${start}–${end}`;
      const fileSlug = start === end ? `hal-${start}` : `hal-${start}-${end}`;
      segments.push({
        id: `range-${idx}-${fileSlug}`,
        fileName: `${safeBase}_bagian-${idx + 1}_${fileSlug}.pdf`,
        label,
        pageIndices: indices,
      });
    } else if (singleMatch) {
      const pageNum = Number(singleMatch[1]);
      if (pageNum < 1) {
        return {
          segments: [],
          error: `Nomor halaman "${token}" tidak valid: halaman dimulai dari 1.`,
        };
      }
      if (pageNum > totalPages) {
        return {
          segments: [],
          error: `Halaman ${pageNum} melebihi total halaman dokumen (${totalPages} halaman).`,
        };
      }

      segments.push({
        id: `range-${idx}-hal-${pageNum}`,
        fileName: `${safeBase}_bagian-${idx + 1}_hal-${pageNum}.pdf`,
        label: `Hal. ${pageNum}`,
        pageIndices: [pageNum - 1],
      });
    } else {
      return {
        segments: [],
        error: `Format rentang "${token}" tidak dikenali. Gunakan angka atau rentang dengan tanda hubung (contoh: 1-3, 5, 8-12).`,
      };
    }
  }

  if (options?.mergeIntoSingle) {
    const mergedIndices: number[] = [];
    for (const seg of segments) {
      mergedIndices.push(...seg.pageIndices);
    }
    const summary = formatPageIndicesCompact(mergedIndices);
    return {
      segments: [
        {
          id: "range-merged",
          fileName: `${safeBase}_rentang_${sanitizeFileName(summary)}.pdf`,
          label: `Gabungan (${summary})`,
          pageIndices: mergedIndices,
        },
      ],
      error: null,
    };
  }

  return { segments, error: null };
}

/**
 * Parses a page selection string like "1-3, 5, 7" into a deduplicated ordered array
 * of 0-based page indices. Useful for Insert-from-PDF or Extract-by-range.
 */
export function parsePageSelectionList(
  input: string,
  totalPages: number
): { indices: number[]; error: string | null } {
  const result = parseCustomSplitRanges(input, totalPages, "pilih", {
    mergeIntoSingle: true,
  });
  if (result.error) {
    return { indices: [], error: result.error };
  }
  const seen = new Set<number>();
  const unique: number[] = [];
  for (const idx of result.segments[0]?.pageIndices ?? []) {
    if (!seen.has(idx)) {
      seen.add(idx);
      unique.push(idx);
    }
  }
  return { indices: unique, error: null };
}

/**
 * Generates SplitSegments for fixed interval splitting (every N pages).
 */
export function buildIntervalSplitSegments(
  interval: number,
  totalPages: number,
  baseName: string
): { segments: SplitSegment[]; error: string | null } {
  if (totalPages <= 0) {
    return {
      segments: [],
      error: "Tidak ada halaman PDF di workspace untuk dipecah.",
    };
  }
  if (!Number.isInteger(interval) || interval < 1) {
    return {
      segments: [],
      error: "Interval halaman harus berupa bilangan bulat minimal 1.",
    };
  }
  if (interval > totalPages) {
    return {
      segments: [],
      error: `Interval (${interval}) melebihi total halaman dokumen (${totalPages} halaman).`,
    };
  }

  const safeBase = sanitizeFileName(stripPdfExtension(baseName || "dokumen"));
  const segments: SplitSegment[] = [];
  let partNum = 1;

  for (let start = 0; start < totalPages; start += interval) {
    const end = Math.min(start + interval - 1, totalPages - 1);
    const indices: number[] = [];
    for (let i = start; i <= end; i++) {
      indices.push(i);
    }
    const label =
      start === end ? `Hal. ${start + 1}` : `Hal. ${start + 1}–${end + 1}`;
    const slug =
      start === end ? `hal-${start + 1}` : `hal-${start + 1}-${end + 1}`;
    segments.push({
      id: `interval-${partNum}`,
      fileName: `${safeBase}_bagian-${String(partNum).padStart(2, "0")}_${slug}.pdf`,
      label: `Bagian ${partNum} (${label})`,
      pageIndices: indices,
    });
    partNum++;
  }

  return { segments, error: null };
}

/**
 * Maps bookmarks from loaded SourcePdfDocuments onto the active workspace pages.
 */
export function resolveWorkspaceBookmarks(
  pages: WorkspacePage[],
  sourceDocs: Record<string, SourcePdfDocument>
): ResolvedWorkspaceBookmark[] {
  // Build lookup: `${sourceDocId}:${sourcePageIndex}` -> first workspace page index
  const firstPageMap = new Map<string, number>();
  pages.forEach((page, wsIdx) => {
    if (page.kind === "pdf" && page.sourceDocId !== undefined && page.sourcePageIndex !== undefined) {
      const key = `${page.sourceDocId}:${page.sourcePageIndex}`;
      if (!firstPageMap.has(key)) {
        firstPageMap.set(key, wsIdx);
      }
    }
  });

  // Collect bookmarks in order of docs present in workspace
  const seenDocIds = new Set<string>();
  const resolved: ResolvedWorkspaceBookmark[] = [];

  for (const page of pages) {
    if (page.kind !== "pdf" || !page.sourceDocId || seenDocIds.has(page.sourceDocId)) {
      continue;
    }
    seenDocIds.add(page.sourceDocId);
    const doc = sourceDocs[page.sourceDocId];
    if (!doc) continue;

    for (const bm of doc.bookmarks) {
      const wsIdx = firstPageMap.get(`${bm.sourceDocId}:${bm.sourcePageIndex}`);
      if (wsIdx !== undefined) {
        resolved.push({
          id: bm.id,
          title: bm.title,
          sourceFileName: bm.sourceFileName,
          level: bm.level,
          workspacePageIndex: wsIdx,
        });
      }
    }
  }

  resolved.sort((a, b) => a.workspacePageIndex - b.workspacePageIndex || a.level - b.level);
  return resolved;
}

/**
 * Builds SplitSegments from selected workspace bookmarks.
 */
export function buildBookmarkSplitSegments(
  resolvedBookmarks: ResolvedWorkspaceBookmark[],
  selectedBookmarkIds: Set<string>,
  totalPages: number,
  baseName: string
): { segments: SplitSegment[]; error: string | null } {
  if (totalPages <= 0) {
    return {
      segments: [],
      error: "Tidak ada halaman PDF di workspace untuk dipecah.",
    };
  }
  if (resolvedBookmarks.length === 0) {
    return {
      segments: [],
      error:
        "Dokumen PDF yang dimuat tidak memiliki metadata bookmark/outline. Gunakan metode Rentang Kustom atau Interval Tetap.",
    };
  }

  const chosen = resolvedBookmarks
    .filter((bm) => selectedBookmarkIds.has(bm.id))
    .sort((a, b) => a.workspacePageIndex - b.workspacePageIndex);

  if (chosen.length === 0) {
    return {
      segments: [],
      error: "Pilih minimal satu bookmark untuk memecah dokumen.",
    };
  }

  // Deduplicate bookmarks that point to the exact same starting page
  const uniqueStarts: ResolvedWorkspaceBookmark[] = [];
  const seenStartPages = new Set<number>();
  for (const bm of chosen) {
    if (!seenStartPages.has(bm.workspacePageIndex)) {
      seenStartPages.add(bm.workspacePageIndex);
      uniqueStarts.push(bm);
    }
  }

  const safeBase = sanitizeFileName(stripPdfExtension(baseName || "dokumen"));
  const segments: SplitSegment[] = [];
  let seq = 1;

  // If the first bookmark starts after page 1, include leading cover/front-matter pages
  if (uniqueStarts[0].workspacePageIndex > 0) {
    const end = uniqueStarts[0].workspacePageIndex - 1;
    const indices: number[] = [];
    for (let i = 0; i <= end; i++) indices.push(i);
    segments.push({
      id: "bm-front-matter",
      fileName: `${String(seq).padStart(2, "0")}_${safeBase}_Halaman_Awal.pdf`,
      label: `Halaman Awal (Hal. 1${end > 0 ? `–${end + 1}` : ""})`,
      pageIndices: indices,
    });
    seq++;
  }

  for (let i = 0; i < uniqueStarts.length; i++) {
    const current = uniqueStarts[i];
    const nextStart =
      i + 1 < uniqueStarts.length
        ? uniqueStarts[i + 1].workspacePageIndex
        : totalPages;
    const startIdx = current.workspacePageIndex;
    const endIdx = Math.max(startIdx, nextStart - 1);

    const indices: number[] = [];
    for (let p = startIdx; p <= endIdx; p++) {
      indices.push(p);
    }

    const cleanTitle = sanitizeFileName(current.title).slice(0, 64) || `Bab_${seq}`;
    const pageRangeText =
      startIdx === endIdx
        ? `Hal. ${startIdx + 1}`
        : `Hal. ${startIdx + 1}–${endIdx + 1}`;

    segments.push({
      id: `bm-seg-${current.id}`,
      fileName: `${String(seq).padStart(2, "0")}_${cleanTitle}.pdf`,
      label: `${current.title} (${pageRangeText})`,
      pageIndices: indices,
    });
    seq++;
  }

  return { segments, error: null };
}
