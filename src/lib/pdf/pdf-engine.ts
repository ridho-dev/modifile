import JSZip from "jszip";
import { degrees, PDFDocument } from "pdf-lib";
import { saveBlobWithFileSaver } from "@/lib/docx/save-file";
import { generateId } from "@/lib/utils";
import { inspectPdfWithPdfJs } from "./pdfjs-service";
import {
  ensurePdfExtension,
  formatPaperDimensionsLabel,
  normalizeRotation,
} from "./range-parser";
import {
  PdfToolError,
  type PdfAttachmentItem,
  type ProgressCallback,
  type SourcePdfDocument,
  type SplitSegment,
  type WorkspacePage,
} from "./types";

const PDF_MAGIC_HEADER = "%PDF-";

/**
 * Checks whether the binary buffer begins with a valid `%PDF-` signature
 * within the first 1024 bytes (per PDF specification).
 */
export function hasPdfMagicSignature(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length, 1024);
  if (limit < 5) return false;
  let ascii = "";
  for (let i = 0; i < limit; i++) {
    ascii += String.fromCharCode(bytes[i]);
  }
  return ascii.includes(PDF_MAGIC_HEADER);
}

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export interface LoadedPdfFileResult {
  sourceDoc: SourcePdfDocument;
  pages: WorkspacePage[];
  existingAttachments: PdfAttachmentItem[];
}

/**
 * Validates and loads a single PDF File completely on the client using pdf-lib + pdfjs-dist.
 * Rejects non-PDF files, encrypted/password-protected PDFs, empty PDFs, and corrupt PDFs
 * with clear, actionable Indonesian error messages.
 */
export async function validateAndLoadPdfFile(
  file: File,
  colorIndex: number,
  onProgress?: ProgressCallback
): Promise<LoadedPdfFileResult> {
  const isPdfName = /\.pdf$/i.test(file.name);
  const isPdfMime =
    file.type === "application/pdf" ||
    file.type === "application/x-pdf" ||
    file.type === "";

  if (!isPdfName && !isPdfMime) {
    throw new PdfToolError(
      "NOT_A_PDF",
      `File "${file.name}" bukan dokumen PDF. Harap unggah file berekstensi .pdf.`
    );
  }

  if (file.size === 0) {
    throw new PdfToolError(
      "EMPTY_PDF",
      `File "${file.name}" kosong (0 byte) dan tidak dapat diproses.`
    );
  }

  onProgress?.({ percent: 15, label: `Membaca "${file.name}"...` });

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  if (!hasPdfMagicSignature(bytes)) {
    throw new PdfToolError(
      "NOT_A_PDF",
      `File "${file.name}" bukan file PDF yang valid (header %PDF tidak ditemukan).`
    );
  }

  onProgress?.({
    percent: 40,
    label: `Memverifikasi struktur "${file.name}"...`,
  });

  // 1. Validate with pdf-lib first (catches encrypted PDFs & extracts exact dimensions)
  let pdfLibDoc: PDFDocument;
  try {
    pdfLibDoc = await PDFDocument.load(bytes, {
      ignoreEncryption: false,
      updateMetadata: false,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const name = err instanceof Error ? err.name : "";

    if (
      name === "EncryptedPDFError" ||
      /encrypted|password|decrypt/i.test(msg)
    ) {
      throw new PdfToolError(
        "ENCRYPTED_PDF",
        `File "${file.name}" terproteksi kata sandi atau terenkripsi sehingga tidak dapat dimodifikasi. Hapus proteksi kata sandi terlebih dahulu.`
      );
    }

    throw new PdfToolError(
      "CORRUPT_PDF",
      `File "${file.name}" rusak atau menggunakan format PDF yang tidak didukung (${msg}).`
    );
  }

  const libPages = pdfLibDoc.getPages();
  if (libPages.length === 0) {
    throw new PdfToolError(
      "EMPTY_PDF",
      `File "${file.name}" tidak memiliki halaman untuk dikelola.`
    );
  }

  const sourceDocId = generateId();

  onProgress?.({
    percent: 70,
    label: `Membaca bookmark & metadata "${file.name}"...`,
  });

  // 2. Inspect with PDF.js (registers proxy cache, reads outlines/bookmarks & embedded attachments)
  const pdfJsInfo = await inspectPdfWithPdfJs(sourceDocId, file.name, bytes);

  const sourceDoc: SourcePdfDocument = {
    id: sourceDocId,
    fileName: file.name,
    fileSize: file.size,
    bytes,
    pageCount: libPages.length,
    bookmarks: pdfJsInfo.bookmarks,
    colorIndex,
    loadedAt: Date.now(),
  };

  const pages: WorkspacePage[] = libPages.map((p, index) => {
    const { width, height } = p.getSize();
    const baseRotation = normalizeRotation(p.getRotation().angle);
    const visualWidth =
      baseRotation === 90 || baseRotation === 270 ? height : width;
    const visualHeight =
      baseRotation === 90 || baseRotation === 270 ? width : height;

    return {
      id: generateId(),
      kind: "pdf",
      sourceDocId,
      sourcePageIndex: index,
      sourceFileName: file.name,
      rotation: 0,
      baseRotation,
      width: visualWidth,
      height: visualHeight,
      paperLabel: formatPaperDimensionsLabel(visualWidth, visualHeight),
    };
  });

  onProgress?.({ percent: 100, label: `"${file.name}" siap dikelola.` });

  return {
    sourceDoc,
    pages,
    existingAttachments: pdfJsInfo.existingAttachments,
  };
}

/**
 * Builds a single PDF Uint8Array from an ordered list of WorkspacePages (including
 * blank pages, rotations, pages merged from multiple source PDFs, and optional attachments).
 */
export async function buildPdfFromWorkspacePages(
  pages: WorkspacePage[],
  sourceDocs: Record<string, SourcePdfDocument>,
  attachments: PdfAttachmentItem[] = [],
  onProgress?: ProgressCallback
): Promise<Uint8Array> {
  if (pages.length === 0) {
    throw new PdfToolError(
      "EMPTY_PDF",
      "Tidak ada halaman yang dipilih untuk diekspor ke PDF."
    );
  }

  try {
    onProgress?.({ percent: 5, label: "Menyiapkan dokumen PDF baru..." });
    const outputDoc = await PDFDocument.create();

    // Parse each referenced source PDF once
    const neededDocIds = Array.from(
      new Set(
        pages
          .filter((p) => p.kind === "pdf" && p.sourceDocId)
          .map((p) => p.sourceDocId as string)
      )
    );

    const parsedSources = new Map<string, PDFDocument>();
    for (let i = 0; i < neededDocIds.length; i++) {
      const docId = neededDocIds[i];
      const src = sourceDocs[docId];
      if (!src) continue;
      onProgress?.({
        percent: 5 + Math.round(((i + 1) / Math.max(neededDocIds.length, 1)) * 20),
        label: `Memuat sumber "${src.fileName}"...`,
      });
      const loaded = await PDFDocument.load(src.bytes, {
        ignoreEncryption: false,
        updateMetadata: false,
      });
      parsedSources.set(docId, loaded);
    }

    // Copy / synthesize each page in workspace order
    for (let i = 0; i < pages.length; i++) {
      const page = pages[i];

      if (page.kind === "blank") {
        const blank = outputDoc.addPage([page.width, page.height]);
        if (page.rotation !== 0) {
          blank.setRotation(degrees(page.rotation));
        }
      } else if (page.sourceDocId && page.sourcePageIndex !== undefined) {
        const srcDoc = parsedSources.get(page.sourceDocId);
        if (!srcDoc) {
          throw new PdfToolError(
            "EXPORT_ERROR",
            `Dokumen sumber "${page.sourceFileName}" tidak ditemukan di memori.`
          );
        }
        const [copied] = await outputDoc.copyPages(srcDoc, [
          page.sourcePageIndex,
        ]);
        if (page.rotation !== 0) {
          const existingAngle = copied.getRotation().angle;
          const nextAngle = normalizeRotation(existingAngle + page.rotation);
          copied.setRotation(degrees(nextAngle));
        }
        outputDoc.addPage(copied);
      }

      if (i % 10 === 0 || i === pages.length - 1) {
        onProgress?.({
          percent: 25 + Math.round(((i + 1) / pages.length) * 55),
          label: `Menyusun halaman ${i + 1} dari ${pages.length}...`,
        });
        await yieldToMainThread();
      }
    }

    // Attach embedded files if any
    if (attachments.length > 0) {
      for (let i = 0; i < attachments.length; i++) {
        const att = attachments[i];
        onProgress?.({
          percent: 80 + Math.round(((i + 1) / attachments.length) * 10),
          label: `Menyisipkan lampiran "${att.fileName}"...`,
        });
        await outputDoc.attach(att.bytes, att.fileName, {
          mimeType: att.mimeType || "application/octet-stream",
          description: att.description || undefined,
          creationDate: new Date(att.addedAt),
          modificationDate: new Date(att.addedAt),
        });
      }
    }

    outputDoc.setProducer("Modifile PDF Studio");
    outputDoc.setCreator("Modifile");

    onProgress?.({ percent: 94, label: "Mengompilasi berkas PDF akhir..." });
    const pdfBytes = await outputDoc.save();
    onProgress?.({ percent: 100, label: "PDF siap diunduh!" });

    return pdfBytes;
  } catch (err: unknown) {
    if (err instanceof PdfToolError) throw err;
    const msg = err instanceof Error ? err.message : String(err);
    throw new PdfToolError(
      "EXPORT_ERROR",
      `Gagal memproses ekspor PDF: ${msg}`
    );
  }
}

export interface SplitOutputFile {
  id: string;
  fileName: string;
  label: string;
  pageCount: number;
  bytes: Uint8Array;
}

/**
 * Splits workspace pages into multiple PDF byte buffers according to SplitSegments.
 * Reuses parsed source PDFDocument instances across all segments for speed.
 */
export async function splitWorkspacePdf(
  pages: WorkspacePage[],
  sourceDocs: Record<string, SourcePdfDocument>,
  segments: SplitSegment[],
  onProgress?: ProgressCallback
): Promise<SplitOutputFile[]> {
  if (segments.length === 0) {
    throw new PdfToolError(
      "INVALID_RANGE",
      "Tidak ada bagian hasil pemecahan PDF yang valid."
    );
  }

  onProgress?.({ percent: 5, label: "Memuat dokumen sumber..." });

  // Identify unique source documents referenced by all segments
  const neededDocIds = new Set<string>();
  let totalTargetPages = 0;
  for (const seg of segments) {
    for (const idx of seg.pageIndices) {
      const p = pages[idx];
      if (!p) {
        throw new PdfToolError(
          "INVALID_RANGE",
          `Indeks halaman ${idx + 1} tidak ditemukan di workspace.`
        );
      }
      totalTargetPages++;
      if (p.kind === "pdf" && p.sourceDocId) {
        neededDocIds.add(p.sourceDocId);
      }
    }
  }

  const parsedSources = new Map<string, PDFDocument>();
  const docIdList = Array.from(neededDocIds);
  for (let i = 0; i < docIdList.length; i++) {
    const docId = docIdList[i];
    const src = sourceDocs[docId];
    if (!src) continue;
    parsedSources.set(
      docId,
      await PDFDocument.load(src.bytes, {
        ignoreEncryption: false,
        updateMetadata: false,
      })
    );
    onProgress?.({
      percent: 5 + Math.round(((i + 1) / Math.max(docIdList.length, 1)) * 15),
      label: `Menyiapkan "${src.fileName}"...`,
    });
  }

  const outputs: SplitOutputFile[] = [];
  let processedPages = 0;

  for (let s = 0; s < segments.length; s++) {
    const seg = segments[s];
    const outDoc = await PDFDocument.create();

    for (const pageIdx of seg.pageIndices) {
      const page = pages[pageIdx];
      if (page.kind === "blank") {
        const blank = outDoc.addPage([page.width, page.height]);
        if (page.rotation !== 0) {
          blank.setRotation(degrees(page.rotation));
        }
      } else if (page.sourceDocId && page.sourcePageIndex !== undefined) {
        const srcDoc = parsedSources.get(page.sourceDocId);
        if (!srcDoc) continue;
        const [copied] = await outDoc.copyPages(srcDoc, [page.sourcePageIndex]);
        if (page.rotation !== 0) {
          const nextAngle = normalizeRotation(
            copied.getRotation().angle + page.rotation
          );
          copied.setRotation(degrees(nextAngle));
        }
        outDoc.addPage(copied);
      }
      processedPages++;
    }

    outDoc.setProducer("Modifile PDF Studio");
    outDoc.setCreator("Modifile");
    const bytes = await outDoc.save();

    outputs.push({
      id: seg.id,
      fileName: ensurePdfExtension(seg.fileName),
      label: seg.label,
      pageCount: seg.pageIndices.length,
      bytes,
    });

    onProgress?.({
      percent:
        20 +
        Math.round(
          (processedPages / Math.max(totalTargetPages, 1)) * 75
        ),
      label: `Membuat file ${s + 1} dari ${segments.length}: ${seg.label}`,
    });
    await yieldToMainThread();
  }

  onProgress?.({ percent: 100, label: "Pemecahan PDF selesai!" });
  return outputs;
}

/**
 * Bundles multiple SplitOutputFiles into a single downloadable ZIP archive.
 */
export async function packageSplitOutputsAsZip(
  files: SplitOutputFile[],
  onProgress?: ProgressCallback
): Promise<Blob> {
  onProgress?.({ percent: 95, label: "Mengemas hasil pecahan ke arsip ZIP..." });
  const zip = new JSZip();
  const usedNames = new Set<string>();

  for (const file of files) {
    let candidate = ensurePdfExtension(file.fileName);
    let counter = 2;
    while (usedNames.has(candidate.toLowerCase())) {
      const base = candidate.replace(/\.pdf$/i, "");
      candidate = `${base}_${counter}.pdf`;
      counter++;
    }
    usedNames.add(candidate.toLowerCase());
    zip.file(candidate, file.bytes);
  }

  const blob = await zip.generateAsync({ type: "blob" });
  onProgress?.({ percent: 100, label: "Arsip ZIP siap diunduh!" });
  return blob;
}

/**
 * Saves a PDF Uint8Array directly to the user's device.
 */
export async function downloadPdfBytes(
  bytes: Uint8Array,
  fileName: string
): Promise<void> {
  const safeCopy = new Uint8Array(bytes.byteLength);
  safeCopy.set(bytes);
  const blob = new Blob([safeCopy], { type: "application/pdf" });
  await saveBlobWithFileSaver(blob, ensurePdfExtension(fileName));
}
