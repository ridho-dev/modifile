import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const execFileAsync = promisify(execFile);

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function convertWithWordCom(
  inputDocx: string,
  outputPdf: string
): Promise<boolean> {
  if (process.platform !== "win32") return false;

  const scriptPath = path.join(
    process.cwd(),
    "scripts",
    "convert-docx-to-pdf.ps1"
  );
  if (!(await fileExists(scriptPath))) return false;

  try {
    await execFileAsync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        scriptPath,
        "-InputDocx",
        inputDocx,
        "-OutputPdf",
        outputPdf,
      ],
      {
        timeout: 60_000,
        windowsHide: true,
      }
    );

    return await fileExists(outputPdf);
  } catch (err) {
    console.warn("Word COM PDF conversion failed:", err);
    return false;
  }
}

async function convertWithLibreOffice(
  inputDocx: string,
  outDir: string,
  expectedPdf: string
): Promise<boolean> {
  const candidates =
    process.platform === "win32"
      ? [
          "C:\\Program Files\\LibreOffice\\program\\soffice.exe",
          "C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe",
          "soffice",
        ]
      : ["soffice", "libreoffice"];

  for (const bin of candidates) {
    try {
      await execFileAsync(
        bin,
        ["--headless", "--convert-to", "pdf", "--outdir", outDir, inputDocx],
        {
          timeout: 60_000,
          windowsHide: true,
        }
      );
      if (await fileExists(expectedPdf)) {
        return true;
      }
    } catch {
      // Try next binary candidate
    }
  }

  return false;
}

export async function POST(request: Request) {
  const tempDir = path.join(os.tmpdir(), `modifile-pdf-${randomUUID()}`);

  try {
    const rawBuffer = await request.arrayBuffer();
    if (!rawBuffer || rawBuffer.byteLength === 0) {
      return NextResponse.json(
        { error: "File dokumen .docx kosong." },
        { status: 400 }
      );
    }

    await fs.mkdir(tempDir, { recursive: true });
    const inputDocx = path.join(tempDir, "document.docx");
    const outputPdf = path.join(tempDir, "document.pdf");

    await fs.writeFile(inputDocx, Buffer.from(rawBuffer));

    let engine: string | null = null;

    if (await convertWithWordCom(inputDocx, outputPdf)) {
      engine = "word-native";
    } else if (await convertWithLibreOffice(inputDocx, tempDir, outputPdf)) {
      engine = "libreoffice";
    }

    if (!engine) {
      return NextResponse.json(
        {
          error:
            "Konverter PDF native (Microsoft Word / LibreOffice) tidak tersedia di server.",
          fallbackAvailable: true,
        },
        { status: 503 }
      );
    }

    const pdfBytes = await fs.readFile(outputPdf);

    return new NextResponse(new Uint8Array(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Cache-Control": "no-store",
        "X-Modifile-Pdf-Engine": engine,
      },
    });
  } catch (err) {
    console.error("Server PDF conversion error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat mengonversi ke PDF.",
        fallbackAvailable: true,
      },
      { status: 500 }
    );
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}
