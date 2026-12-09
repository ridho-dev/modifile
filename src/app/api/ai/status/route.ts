import { NextResponse } from "next/server";
import { resolveGeminiModel } from "@/lib/ai/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const hasServerKey = Boolean(process.env.GEMINI_API_KEY?.trim());
  const defaultModel = resolveGeminiModel(process.env.GEMINI_MODEL?.trim());

  return NextResponse.json(
    {
      hasServerKey,
      defaultModel,
    },
    {
      headers: { "Cache-Control": "no-store" },
    }
  );
}
