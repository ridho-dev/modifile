import { NextResponse } from "next/server";
import {
  extractPlainTextFromDocxBuffer,
  extractPlainTextFromXlsxBuffer,
} from "@/lib/ai/document-text";
import {
  extractFieldsWithGemini,
  GeminiApiError,
  type GeminiInputPart,
} from "@/lib/ai/gemini-extract";
import {
  MAX_SURAT_FILES,
  MAX_SURAT_TOTAL_BYTES,
  resolveGeminiModel,
  type ExtractFieldSpec,
} from "@/lib/ai/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const INLINE_MIME_BY_EXT: Record<string, string> = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

function getExtension(fileName: string): string {
  const idx = fileName.lastIndexOf(".");
  return idx >= 0 ? fileName.slice(idx).toLowerCase() : "";
}

export async function POST(request: Request) {
  try {
    const headerApiKey = request.headers.get("X-Gemini-Api-Key")?.trim() ?? "";
    const serverApiKey = process.env.GEMINI_API_KEY?.trim() ?? "";
    const apiKey = headerApiKey || serverApiKey;

    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "API Key Gemini belum diatur. Masukkan API Key Gemini Anda di panel pengaturan AI atau tambahkan GEMINI_API_KEY di .env.local.",
        },
        { status: 400 }
      );
    }

    const formData = await request.formData();
    const rawFiles = formData
      .getAll("files")
      .filter((entry): entry is File => entry instanceof File && entry.size > 0);

    if (rawFiles.length === 0) {
      return NextResponse.json(
        { error: "Pilih minimal 1 file surat masuk untuk dipindai oleh AI." },
        { status: 400 }
      );
    }

    if (rawFiles.length > MAX_SURAT_FILES) {
      return NextResponse.json(
        {
          error: `Maksimal ${MAX_SURAT_FILES} file surat masuk dapat dipindai sekaligus.`,
        },
        { status: 400 }
      );
    }

    const totalSize = rawFiles.reduce((sum, f) => sum + f.size, 0);
    if (totalSize > MAX_SURAT_TOTAL_BYTES) {
      return NextResponse.json(
        {
          error:
            "Total ukuran file surat masuk melebihi batas 15 MB. Kompres atau unggah file yang lebih kecil.",
        },
        { status: 413 }
      );
    }

    const rawFieldsStr = formData.get("fields");
    if (typeof rawFieldsStr !== "string" || !rawFieldsStr.trim()) {
      return NextResponse.json(
        { error: "Daftar variabel template tidak ditemukan." },
        { status: 400 }
      );
    }

    let fields: ExtractFieldSpec[];
    try {
      const parsed = JSON.parse(rawFieldsStr) as unknown;
      if (!Array.isArray(parsed) || parsed.length === 0) {
        throw new Error("Empty fields");
      }
      fields = parsed
        .filter(
          (item): item is ExtractFieldSpec =>
            Boolean(item) &&
            typeof item === "object" &&
            typeof (item as ExtractFieldSpec).key === "string" &&
            (item as ExtractFieldSpec).key.trim().length > 0
        )
        .map((item) => ({
          key: item.key.trim(),
          label:
            typeof item.label === "string" && item.label.trim()
              ? item.label.trim()
              : item.key.trim(),
          type:
            item.type === "date" || item.type === "textarea"
              ? item.type
              : "text",
        }));
    } catch {
      return NextResponse.json(
        { error: "Format daftar variabel tidak valid." },
        { status: 400 }
      );
    }

    if (fields.length === 0) {
      return NextResponse.json(
        { error: "Template ini tidak memiliki variabel {{...}} untuk diisi." },
        { status: 400 }
      );
    }

    const rawModel = formData.get("model");
    const model = resolveGeminiModel(
      typeof rawModel === "string" ? rawModel : process.env.GEMINI_MODEL
    );

    const rawContext = formData.get("contextLabel");
    const contextLabel =
      typeof rawContext === "string" && rawContext.trim()
        ? rawContext.trim()
        : undefined;

    // Convert each uploaded incoming letter into Gemini multimodal/text parts
    const documentParts: GeminiInputPart[] = [];
    const processedFiles: string[] = [];

    for (const file of rawFiles) {
      const ext = getExtension(file.name);
      const buffer = Buffer.from(await file.arrayBuffer());

      const inlineMime =
        INLINE_MIME_BY_EXT[ext] ??
        (file.type === "application/pdf" || file.type.startsWith("image/")
          ? file.type
          : null);

      if (inlineMime) {
        documentParts.push({
          text: `=== Lampiran Dokumen: ${file.name} ===`,
        });
        documentParts.push({
          inlineData: {
            mimeType: inlineMime,
            data: buffer.toString("base64"),
          },
        });
        processedFiles.push(file.name);
        continue;
      }

      if (ext === ".docx") {
        let extractedText = "";
        try {
          extractedText = extractPlainTextFromDocxBuffer(buffer);
        } catch {
          return NextResponse.json(
            {
              error: `File Word "${file.name}" tidak dapat dibaca. Pastikan format .docx valid.`,
            },
            { status: 400 }
          );
        }
        documentParts.push({
          text: `=== Isi Dokumen Word (${file.name}) ===\n${
            extractedText || "(Dokumen Word tidak memiliki teks terbaca)"
          }`,
        });
        processedFiles.push(file.name);
        continue;
      }

      if (ext === ".xlsx") {
        let extractedText = "";
        try {
          extractedText = extractPlainTextFromXlsxBuffer(buffer);
        } catch {
          return NextResponse.json(
            {
              error: `File Excel "${file.name}" tidak dapat dibaca. Pastikan format .xlsx valid.`,
            },
            { status: 400 }
          );
        }
        documentParts.push({
          text: `=== Isi Dokumen Excel (${file.name}) ===\n${
            extractedText || "(Dokumen Excel tidak memiliki sel teks terbaca)"
          }`,
        });
        processedFiles.push(file.name);
        continue;
      }

      if (ext === ".txt" || file.type.startsWith("text/")) {
        const textContent = buffer.toString("utf8").slice(0, 45_000);
        documentParts.push({
          text: `=== Isi Teks Surat (${file.name}) ===\n${textContent}`,
        });
        processedFiles.push(file.name);
        continue;
      }

      return NextResponse.json(
        {
          error: `Format file "${file.name}" tidak didukung. Gunakan PDF, gambar (JPG/PNG/WebP), Word (.docx), Excel (.xlsx), atau teks (.txt).`,
        },
        { status: 400 }
      );
    }

    const result = await extractFieldsWithGemini({
      apiKey,
      model,
      fields,
      documentParts,
      processedFiles,
      contextLabel,
    });

    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof GeminiApiError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.status }
      );
    }
    console.error("AI surat extraction error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat memproses surat masuk dengan Gemini AI.",
      },
      { status: 500 }
    );
  }
}
