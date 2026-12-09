export type RotationAngle = 0 | 90 | 180 | 270;

export interface PdfBookmarkItem {
  id: string;
  title: string;
  sourceDocId: string;
  sourceFileName: string;
  /** 0-based page index inside the source PDF */
  sourcePageIndex: number;
  /** 0 = top-level chapter, 1 = sub-chapter, etc. */
  level: number;
}

export interface SourcePdfDocument {
  id: string;
  fileName: string;
  fileSize: number;
  /** Immutable raw PDF bytes kept in memory for lossless pdf-lib copying */
  bytes: Uint8Array;
  pageCount: number;
  bookmarks: PdfBookmarkItem[];
  colorIndex: number;
  loadedAt: number;
}

export interface WorkspacePage {
  id: string;
  kind: "pdf" | "blank";
  sourceDocId?: string;
  /** 0-based page index in the source PDF */
  sourcePageIndex?: number;
  sourceFileName: string;
  /** Additional user-applied clockwise rotation (0 | 90 | 180 | 270) */
  rotation: RotationAngle;
  /** Original page rotation from source PDF metadata (0 | 90 | 180 | 270) */
  baseRotation: number;
  /** Page width in PDF points (72 pt = 1 inch) as seen before user rotation */
  width: number;
  /** Page height in PDF points (72 pt = 1 inch) as seen before user rotation */
  height: number;
  paperLabel: string;
}

export interface PdfAttachmentItem {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  bytes: Uint8Array;
  description?: string;
  addedAt: number;
  isExisting?: boolean;
}

export interface WorkspaceSnapshot {
  pages: WorkspacePage[];
  attachments: PdfAttachmentItem[];
  sourceOrder: string[];
}

export interface ProgressState {
  percent: number;
  label: string;
}

export type ProgressCallback = (progress: ProgressState) => void;

export interface SplitSegment {
  id: string;
  fileName: string;
  label: string;
  /** 0-based indices into the active workspace pages array */
  pageIndices: number[];
}

export interface ResolvedWorkspaceBookmark {
  id: string;
  title: string;
  sourceFileName: string;
  level: number;
  /** 0-based index in the current workspace pages array */
  workspacePageIndex: number;
}

export type PdfErrorCode =
  | "NOT_A_PDF"
  | "ENCRYPTED_PDF"
  | "CORRUPT_PDF"
  | "EMPTY_PDF"
  | "INVALID_RANGE"
  | "NO_BOOKMARKS"
  | "EXPORT_ERROR";

export class PdfToolError extends Error {
  public readonly code: PdfErrorCode;

  constructor(code: PdfErrorCode, message: string) {
    super(message);
    this.name = "PdfToolError";
    this.code = code;
  }
}

export const SOURCE_FILE_COLORS = [
  {
    dot: "bg-indigo-500",
    badge: "border-indigo-200 bg-indigo-50 text-indigo-700",
    ring: "ring-indigo-500/30",
  },
  {
    dot: "bg-emerald-500",
    badge: "border-emerald-200 bg-emerald-50 text-emerald-700",
    ring: "ring-emerald-500/30",
  },
  {
    dot: "bg-amber-500",
    badge: "border-amber-200 bg-amber-50 text-amber-700",
    ring: "ring-amber-500/30",
  },
  {
    dot: "bg-rose-500",
    badge: "border-rose-200 bg-rose-50 text-rose-700",
    ring: "ring-rose-500/30",
  },
  {
    dot: "bg-sky-500",
    badge: "border-sky-200 bg-sky-50 text-sky-700",
    ring: "ring-sky-500/30",
  },
  {
    dot: "bg-violet-500",
    badge: "border-violet-200 bg-violet-50 text-violet-700",
    ring: "ring-violet-500/30",
  },
] as const;

export const PAPER_PRESETS = {
  match: { id: "match", label: "Sesuai Halaman Acuan", width: 0, height: 0 },
  a4: { id: "a4", label: "A4 (210 × 297 mm)", width: 595.28, height: 841.89 },
  f4: {
    id: "f4",
    label: "F4 / Folio (215 × 330 mm)",
    width: 609.45,
    height: 935.43,
  },
  letter: {
    id: "letter",
    label: "Letter (216 × 279 mm)",
    width: 612,
    height: 792,
  },
  legal: {
    id: "legal",
    label: "Legal (216 × 356 mm)",
    width: 612,
    height: 1008,
  },
} as const;

export type PaperPresetId = keyof typeof PAPER_PRESETS;
