import { sanitizeFileName } from "@/lib/utils";
import type { PaperDimensions, TemplateFileType } from "@/types/template";
import { saveBlobWithFileSaver } from "./save-file";

export interface PdfExportResult {
  fileName: string;
  engine: "word-native" | "excel-native" | "libreoffice" | "browser-fallback";
}

async function convertDocxViaBrowserFallback(
  filledDocxBuffer: ArrayBuffer,
  paperSize: PaperDimensions
): Promise<Blob> {
  const [{ renderAsync }, html2pdfRaw] = await Promise.all([
    import("docx-preview"),
    import("html2pdf.js"),
  ]);

  const html2pdfMod = html2pdfRaw as unknown as { default?: unknown };
  const candidate = html2pdfMod.default ?? html2pdfRaw;
  const html2pdf =
    typeof candidate === "function"
      ? (candidate as (el?: HTMLElement) => {
          set: (opt: Record<string, unknown>) => {
            from: (el: HTMLElement) => { outputPdf: (t: string) => Promise<Blob> };
          };
        })
      : null;

  if (!html2pdf) {
    throw new Error("Konverter PDF cadangan gagal dimuat.");
  }

  const MM_TO_PX = 96 / 25.4;
  const pageWidthPx = Math.ceil(paperSize.widthMm * MM_TO_PX);
  const pageHeightPx = Math.ceil(paperSize.heightMm * MM_TO_PX);

  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.position = "fixed";
  iframe.style.left = "-10000px";
  iframe.style.top = "0";
  iframe.style.width = `${pageWidthPx + 40}px`;
  iframe.style.height = `${pageHeightPx + 40}px`;
  iframe.style.border = "0";
  iframe.style.opacity = "0";
  iframe.style.pointerEvents = "none";

  document.body.appendChild(iframe);

  try {
    const iframeDoc = iframe.contentDocument;
    if (!iframeDoc) {
      throw new Error("Gagal menyiapkan kontainer konversi PDF.");
    }

    iframeDoc.open();
    iframeDoc.write(`<!DOCTYPE html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <style>
      * { box-sizing: border-box; }
      html, body { margin: 0; padding: 0; background: #ffffff; color: #111827; }
      .pdf-docx-wrapper { background: #ffffff !important; padding: 0 !important; margin: 0 !important; display: block !important; }
      .pdf-docx-wrapper > section.pdf-docx { box-shadow: none !important; margin: 0 !important; background: #ffffff !important; overflow: hidden !important; page-break-after: always; }
      .pdf-docx-wrapper > section.pdf-docx:last-child { page-break-after: auto; }
    </style>
  </head>
  <body>
    <div id="pdf-style-host"></div>
    <div id="pdf-render-host"></div>
  </body>
</html>`);
    iframeDoc.close();

    const styleHost = iframeDoc.getElementById("pdf-style-host");
    const renderHost = iframeDoc.getElementById("pdf-render-host");
    if (!styleHost || !renderHost) {
      throw new Error("Kontainer render PDF tidak ditemukan.");
    }

    await renderAsync(filledDocxBuffer.slice(0), renderHost, styleHost, {
      className: "pdf-docx",
      inWrapper: true,
      ignoreWidth: false,
      ignoreHeight: false,
      ignoreFonts: false,
      breakPages: true,
      ignoreLastRenderedPageBreak: false,
      useBase64URL: true,
      renderHeaders: true,
      renderFooters: true,
      renderFootnotes: true,
      renderEndnotes: true,
    });

    if (iframeDoc.fonts?.ready) {
      await iframeDoc.fonts.ready;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));

    const sections = Array.from(
      renderHost.querySelectorAll<HTMLElement>("section.pdf-docx")
    );
    for (const sec of sections) {
      sec.style.width = `${paperSize.widthMm}mm`;
      sec.style.minHeight = `${Math.max(10, paperSize.heightMm - 0.5)}mm`;
      sec.style.height = `${Math.max(10, paperSize.heightMm - 0.5)}mm`;
    }

    const wrapper =
      renderHost.querySelector<HTMLElement>(".pdf-docx-wrapper") ?? renderHost;
    iframe.style.height = `${Math.max(pageHeightPx, wrapper.scrollHeight) + 40}px`;

    return await html2pdf()
      .set({
        margin: 0,
        image: { type: "jpeg", quality: 0.98 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          backgroundColor: "#ffffff",
          logging: false,
          windowWidth: pageWidthPx,
          scrollX: 0,
          scrollY: 0,
        },
        jsPDF: {
          unit: "mm",
          format: [paperSize.widthMm, paperSize.heightMm],
          orientation: paperSize.orientation,
          compress: true,
        },
        pagebreak: { mode: ["css", "legacy"] },
      })
      .from(wrapper)
      .outputPdf("blob");
  } finally {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }
}

/**
 * Converts a filled `.docx` or `.xlsx` ArrayBuffer into `.pdf` using the server's
 * native Microsoft Word / Microsoft Excel / LibreOffice engine.
 */
export async function downloadFilledPdf(params: {
  filledBuffer: ArrayBuffer;
  fileType: TemplateFileType;
  outputName: string;
  paperSize: PaperDimensions;
  sheetIndices?: number[];
}): Promise<PdfExportResult> {
  const baseName = params.outputName.replace(/\.(docx|xlsx|pdf)$/i, "");
  const fileName = `${sanitizeFileName(baseName)}.pdf`;

  const contentType =
    params.fileType === "xlsx"
      ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

  let pdfBlob: Blob | null = null;
  let engine: PdfExportResult["engine"] =
    params.fileType === "xlsx" ? "excel-native" : "word-native";
  let serverErrorMessage: string | null = null;

  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "X-Modifile-File-Type": params.fileType,
  };
  if (params.fileType === "xlsx" && params.sheetIndices && params.sheetIndices.length > 0) {
    headers["X-Modifile-Sheet-Indices"] = params.sheetIndices.join(",");
  }

  try {
    const response = await fetch("/api/convert-pdf", {
      method: "POST",
      headers,
      body: params.filledBuffer.slice(0),
    });

    if (response.ok) {
      pdfBlob = await response.blob();
      const headerEngine = response.headers.get("X-Modifile-Pdf-Engine");
      if (headerEngine === "libreoffice") {
        engine = "libreoffice";
      } else if (headerEngine === "excel-native") {
        engine = "excel-native";
      } else {
        engine = "word-native";
      }
    } else {
      const errBody = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      serverErrorMessage = errBody?.error ?? null;
    }
  } catch (err) {
    console.warn("Native PDF API unavailable:", err);
  }

  if (!pdfBlob) {
    if (params.fileType === "xlsx") {
      throw new Error(
        serverErrorMessage ??
          "Konversi Excel ke PDF membutuhkan Microsoft Excel atau LibreOffice di server lokal."
      );
    }
    pdfBlob = await convertDocxViaBrowserFallback(
      params.filledBuffer,
      params.paperSize
    );
    engine = "browser-fallback";
  }

  await saveBlobWithFileSaver(pdfBlob, fileName);

  return { fileName, engine };
}
