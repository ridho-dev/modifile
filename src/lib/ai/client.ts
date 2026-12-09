import type {
  AiModelsResponse,
  AiStatusResponse,
  ExtractFieldSpec,
  ExtractSuratResponse,
  GeminiModelId,
} from "./types";
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODELS,
  resolveGeminiModel,
} from "./types";

const STORAGE_KEY_API_KEY = "modifile_gemini_api_key";
const STORAGE_KEY_MODEL = "modifile_gemini_model";

export function loadSavedGeminiApiKey(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(STORAGE_KEY_API_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveGeminiApiKey(apiKey: string): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed = apiKey.trim();
    if (trimmed) {
      window.localStorage.setItem(STORAGE_KEY_API_KEY, trimmed);
    } else {
      window.localStorage.removeItem(STORAGE_KEY_API_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSavedGeminiModel(): GeminiModelId {
  if (typeof window === "undefined") return DEFAULT_GEMINI_MODEL;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_MODEL);
    const resolved = resolveGeminiModel(raw);
    if (raw && raw !== resolved) {
      // Automatically migrate retired saved model IDs (e.g. gemini-2.5-flash)
      window.localStorage.setItem(STORAGE_KEY_MODEL, resolved);
    }
    return resolved;
  } catch {
    return DEFAULT_GEMINI_MODEL;
  }
}

export function saveGeminiModel(model: GeminiModelId): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY_MODEL, resolveGeminiModel(model));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchAvailableGeminiModels(
  apiKey?: string
): Promise<AiModelsResponse> {
  try {
    const headers: Record<string, string> = {};
    const trimmed = apiKey?.trim();
    if (trimmed) {
      headers["X-Gemini-Api-Key"] = trimmed;
    }

    const res = await fetch("/api/ai/models", {
      headers,
      cache: "no-store",
    });

    if (!res.ok) {
      return {
        models: GEMINI_MODELS,
        syncedFromApi: false,
        defaultModel: DEFAULT_GEMINI_MODEL,
      };
    }

    const data = (await res.json()) as Partial<AiModelsResponse>;
    const models =
      Array.isArray(data.models) && data.models.length > 0
        ? data.models
        : GEMINI_MODELS;

    return {
      models,
      syncedFromApi: Boolean(data.syncedFromApi),
      defaultModel: resolveGeminiModel(data.defaultModel),
      note: data.note,
    };
  } catch {
    return {
      models: GEMINI_MODELS,
      syncedFromApi: false,
      defaultModel: DEFAULT_GEMINI_MODEL,
    };
  }
}

export async function fetchAiStatus(): Promise<AiStatusResponse> {
  try {
    const res = await fetch("/api/ai/status", { cache: "no-store" });
    if (!res.ok) {
      return { hasServerKey: false, defaultModel: DEFAULT_GEMINI_MODEL };
    }
    const data = (await res.json()) as Partial<AiStatusResponse>;
    return {
      hasServerKey: Boolean(data.hasServerKey),
      defaultModel: resolveGeminiModel(data.defaultModel),
    };
  } catch {
    return { hasServerKey: false, defaultModel: DEFAULT_GEMINI_MODEL };
  }
}

export async function extractSuratWithGemini(params: {
  files: File[];
  fields: ExtractFieldSpec[];
  apiKey?: string;
  model: GeminiModelId;
  contextLabel?: string;
}): Promise<ExtractSuratResponse> {
  const formData = new FormData();
  for (const file of params.files) {
    formData.append("files", file);
  }
  formData.append("fields", JSON.stringify(params.fields));
  formData.append("model", params.model);
  if (params.contextLabel) {
    formData.append("contextLabel", params.contextLabel);
  }

  const headers: Record<string, string> = {};
  const trimmedKey = params.apiKey?.trim();
  if (trimmedKey) {
    headers["X-Gemini-Api-Key"] = trimmedKey;
  }

  const response = await fetch("/api/ai/extract-surat", {
    method: "POST",
    headers,
    body: formData,
  });

  const payload = (await response.json().catch(() => null)) as
    | (ExtractSuratResponse & { error?: string })
    | null;

  if (!response.ok || !payload) {
    throw new Error(
      payload?.error ??
        `Gagal mengekstrak data surat dengan Gemini (HTTP ${response.status}).`
    );
  }

  return payload;
}
