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

async function runPowerShellConverter(
  scriptName: string,
  inputArgName: string,
  inputPath: string,
  outputPdf: string,
  extraArgs: string[] = []
): Promise<boolean> {
  if (process.platform !== "win32") return false;

  const scriptPath = path.join(process.cwd(), "scripts", scriptName);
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
        inputArgName,
        inputPath,
        "-OutputPdf",
        outputPdf,
        ...extraArgs,
      ],
      {
        timeout: 60_000,
        windowsHide: true,
      }
    );

    return await fileExists(outputPdf);
  } catch (err) {
    console.warn(`Office COM conversion (${scriptName}) failed:`, err);
    return false;
  }
}

async function convertWithLibreOffice(
  inputPath: string,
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
        ["--headless", "--convert-to", "pdf", "--outdir", outDir, inputPath],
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
        { error: "File dokumen kosong." },
        { status: 400 }
      );
    }

    const headerType = request.headers.get("X-Modifile-File-Type");
    const contentType = request.headers.get("Content-Type") ?? "";
    const isXlsx =
      headerType === "xlsx" || contentType.includes("spreadsheetml");

    await fs.mkdir(tempDir, { recursive: true });
    const inputPath = path.join(tempDir, isXlsx ? "document.xlsx" : "document.docx");
    const outputPdf = path.join(tempDir, "document.pdf");

    await fs.writeFile(inputPath, Buffer.from(rawBuffer));

    const rawSheetIndices = request.headers.get("X-Modifile-Sheet-Indices")?.trim() ?? "";
    const validSheetIndices = /^\d+(,\d+)*$/.test(rawSheetIndices)
      ? rawSheetIndices
      : "";

    let engine: string | null = null;

    if (isXlsx) {
      const excelExtraArgs = validSheetIndices
        ? ["-SheetIndices", validSheetIndices]
        : [];
      if (
        await runPowerShellConverter(
          "convert-xlsx-to-pdf.ps1",
          "-InputXlsx",
          inputPath,
          outputPdf,
          excelExtraArgs
        )
      ) {
        engine = "excel-native";
      } else if (await convertWithLibreOffice(inputPath, tempDir, outputPdf)) {
        engine = "libreoffice";
      }
    } else {
      if (
        await runPowerShellConverter(
          "convert-docx-to-pdf.ps1",
          "-InputDocx",
          inputPath,
          outputPdf
        )
      ) {
        engine = "word-native";
      } else if (await convertWithLibreOffice(inputPath, tempDir, outputPdf)) {
        engine = "libreoffice";
      }
    }

    if (!engine) {
      return NextResponse.json(
        {
          error: isXlsx
            ? "Konverter PDF native (Microsoft Excel / LibreOffice) tidak tersedia di server."
            : "Konverter PDF native (Microsoft Word / LibreOffice) tidak tersedia di server.",
          fallbackAvailable: !isXlsx,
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
      },
      { status: 500 }
    );
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}
