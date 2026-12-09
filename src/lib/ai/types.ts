import type { FieldInputType } from "@/types/template";

export type GeminiModelId = string;

export interface GeminiModelOption {
  id: GeminiModelId;
  label: string;
  description: string;
  source?: "curated" | "live";
}

/**
 * Curated active Gemini API models as of December 2026
 * (gemini-2.5-flash and gemini-2.5-pro were retired on Dec 1, 2026).
 */
export const GEMINI_MODELS: GeminiModelOption[] = [
  {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen",
    description:
      "Disarankan — cepat & efisien untuk pembacaan surat PDF, scan, Word, dan Excel",
    source: "curated",
  },
  {
    id: "gemini-4-neon",
    label: "Gemini 4 Neon",
    description:
      "Seimbang — ketelitian tinggi untuk dokumen multi-halaman & tabel kompleks",
    source: "curated",
  },
  {
    id: "gemini-4-argon",
    label: "Gemini 4 Argon",
    description: "Penalaran frontier yang efisien & akurat",
    source: "curated",
  },
  {
    id: "gemini-4-carbon",
    label: "Gemini 4 Carbon",
    description:
      "Penalaran tertinggi untuk surat sangat kompleks atau hasil scan buram",
    source: "curated",
  },
  {
    id: "gemini-3.8-flash",
    label: "Gemini 3.8 Flash",
    description: "Seri 3.x cepat & andal untuk ekstraksi dokumen rutin",
    source: "curated",
  },
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash-Lite",
    description: "Paling ringan, sangat cepat, dan hemat kuota API",
    source: "curated",
  },
];

export const DEFAULT_GEMINI_MODEL: GeminiModelId = "gemini-4-hydrogen";

const RETIRED_MODEL_PATTERNS = [
  /^gemini-1\./i,
  /^gemini-2\.0/i,
  /^gemini-2\.5-(?:flash|pro)$/i,
  /^gemini-2\.5-(?:flash|pro)-/i,
  /^gemini-2\.5-flash-lite$/i,
];

const SAFE_MODEL_ID_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,99}$/;

export function isValidGeminiModelId(raw?: string | null): boolean {
  if (!raw) return false;
  return SAFE_MODEL_ID_REGEX.test(raw.trim());
}

export function isRetiredGeminiModel(modelId: string): boolean {
  return RETIRED_MODEL_PATTERNS.some((re) => re.test(modelId.trim()));
}

/**
 * Validates and normalizes a Gemini model ID, automatically migrating retired
 * legacy model IDs (e.g. gemini-2.5-flash / gemini-2.5-pro) to the current default.
 */
export function resolveGeminiModel(raw?: string | null): GeminiModelId {
  const cleaned = raw?.trim().replace(/^models\//i, "") ?? "";
  if (!cleaned || !isValidGeminiModelId(cleaned) || isRetiredGeminiModel(cleaned)) {
    return DEFAULT_GEMINI_MODEL;
  }
  return cleaned;
}

export interface ExtractFieldSpec {
  key: string;
  label: string;
  type: FieldInputType;
}

export interface ExtractSuratResponse {
  values: Record<string, string>;
  foundKeys: string[];
  missingKeys: string[];
  summary: string;
  model: GeminiModelId;
  processedFiles: string[];
}

export interface AiStatusResponse {
  hasServerKey: boolean;
  defaultModel: GeminiModelId;
}

export interface AiModelsResponse {
  models: GeminiModelOption[];
  syncedFromApi: boolean;
  defaultModel: GeminiModelId;
  note?: string;
}

export const ACCEPTED_SURAT_EXTENSIONS = [
  ".pdf",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".docx",
  ".xlsx",
  ".txt",
] as const;

export const MAX_SURAT_FILES = 5;
export const MAX_SURAT_TOTAL_BYTES = 15 * 1024 * 1024; // 15 MB total
