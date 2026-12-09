import { NextResponse } from "next/server";
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODELS,
  isRetiredGeminiModel,
  isValidGeminiModelId,
  type GeminiModelOption,
} from "@/lib/ai/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface GoogleModelListItem {
  name?: string;
  displayName?: string;
  description?: string;
  supportedGenerationMethods?: string[];
}

const EXCLUDED_SPECIALIZED_REGEX =
  /(embed|embedding|imagen|veo|tts|audio|live|image|robotics|computer-use|aqa|bison|gecko|learnlm|gemma)/i;

function computeModelSortScore(id: string): number {
  const lower = id.toLowerCase();
  const curatedIdx = GEMINI_MODELS.findIndex((m) => m.id === lower);
  if (curatedIdx >= 0) {
    return 1000 - curatedIdx;
  }
  // Extract numeric version e.g. gemini-4.2 -> 4.2, gemini-3.8 -> 3.8
  const verMatch = /^gemini-(\d+(?:\.\d+)?)/i.exec(lower);
  const ver = verMatch ? parseFloat(verMatch[1]) : 0;
  const previewPenalty = lower.includes("preview") || lower.includes("exp") ? -0.05 : 0;
  return ver * 100 + previewPenalty;
}

export async function GET(request: Request) {
  const headerApiKey = request.headers.get("X-Gemini-Api-Key")?.trim() ?? "";
  const serverApiKey = process.env.GEMINI_API_KEY?.trim() ?? "";
  const apiKey = headerApiKey || serverApiKey;

  if (!apiKey) {
    return NextResponse.json(
      {
        models: GEMINI_MODELS,
        syncedFromApi: false,
        defaultModel: DEFAULT_GEMINI_MODEL,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models?pageSize=100",
      {
        headers: {
          "x-goog-api-key": apiKey,
        },
        signal: AbortSignal.timeout(15_000),
        cache: "no-store",
      }
    );

    if (!res.ok) {
      return NextResponse.json(
        {
          models: GEMINI_MODELS,
          syncedFromApi: false,
          defaultModel: DEFAULT_GEMINI_MODEL,
          note: `Gagal menyinkronkan daftar model dari API Gemini (HTTP ${res.status}). Menampilkan daftar terbaru bawaan.`,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const payload = (await res.json().catch(() => null)) as {
      models?: GoogleModelListItem[];
    } | null;

    const curatedById = new Map(GEMINI_MODELS.map((m) => [m.id, m]));
    const liveModels: GeminiModelOption[] = [];
    const seen = new Set<string>();

    for (const item of payload?.models ?? []) {
      const methods = item.supportedGenerationMethods ?? [];
      if (!methods.includes("generateContent")) continue;

      const rawId = (item.name ?? "").replace(/^models\//i, "").trim();
      if (!rawId || !rawId.toLowerCase().startsWith("gemini-")) continue;
      if (!isValidGeminiModelId(rawId)) continue;
      if (isRetiredGeminiModel(rawId)) continue;
      if (EXCLUDED_SPECIALIZED_REGEX.test(rawId)) continue;
      if (seen.has(rawId)) continue;

      seen.add(rawId);
      const curated = curatedById.get(rawId);
      liveModels.push({
        id: rawId,
        label: curated?.label ?? item.displayName?.trim() ?? rawId,
        description:
          curated?.description ??
          item.description?.trim() ??
          `Model Gemini aktif (${rawId})`,
        source: "live",
      });
    }

    if (liveModels.length === 0) {
      return NextResponse.json(
        {
          models: GEMINI_MODELS,
          syncedFromApi: false,
          defaultModel: DEFAULT_GEMINI_MODEL,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    liveModels.sort(
      (a, b) => computeModelSortScore(b.id) - computeModelSortScore(a.id)
    );

    const bestDefault = liveModels.some((m) => m.id === DEFAULT_GEMINI_MODEL)
      ? DEFAULT_GEMINI_MODEL
      : liveModels[0].id;

    return NextResponse.json(
      {
        models: liveModels,
        syncedFromApi: true,
        defaultModel: bestDefault,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      {
        models: GEMINI_MODELS,
        syncedFromApi: false,
        defaultModel: DEFAULT_GEMINI_MODEL,
        note: "Tidak dapat menyinkronkan model dari API Gemini. Menampilkan daftar model terbaru bawaan.",
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
}
