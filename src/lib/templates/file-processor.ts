import { parseDocxTemplate } from "@/lib/docx/parser";
import { parseXlsxTemplate } from "@/lib/xlsx/parser";
import type { PaperDimensions, TemplateFileType } from "@/types/template";

export interface ParsedTemplateFile {
  fileType: TemplateFileType;
  fields: string[];
  paperSize: PaperDimensions;
}

export function detectTemplateFileType(
  fileName: string
): TemplateFileType | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".docx")) return "docx";
  if (lower.endsWith(".xlsx")) return "xlsx";
  return null;
}

export function parseTemplateFile(
  fileName: string,
  arrayBuffer: ArrayBuffer
): ParsedTemplateFile {
  const fileType = detectTemplateFileType(fileName);
  if (!fileType) {
    throw new Error(
      "Format file tidak didukung. Harap pilih file Microsoft Word (.docx) atau Excel (.xlsx)."
    );
  }

  if (fileType === "xlsx") {
    const parsed = parseXlsxTemplate(arrayBuffer);
    return {
      fileType: "xlsx",
      fields: parsed.fields,
      paperSize: parsed.paperSize,
    };
  }

  const parsed = parseDocxTemplate(arrayBuffer);
  return {
    fileType: "docx",
    fields: parsed.fields,
    paperSize: parsed.paperSize,
  };
}
