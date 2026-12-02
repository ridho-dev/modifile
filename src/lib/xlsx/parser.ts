import PizZip from "pizzip";
import type { PaperDimensions } from "@/types/template";

export interface ParsedXlsxTemplate {
  fields: string[];
  paperSize: PaperDimensions;
  sheetCount: number;
}

export function decodeXmlEntities(str: string): string {
  return str
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(parseInt(dec, 10))
    )
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

export function escapeXmlEntities(str: string): string {
  return str
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Extracts merged plain text from an Excel <si> or <is> XML block
 * (stripping phonetic runs <rPh> so only visible cell text is read).
 */
export function extractTextFromExcelStringBlock(blockXml: string): string {
  const withoutPhonetic = blockXml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");
  const parts: string[] = [];
  const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
  let match: RegExpExecArray | null;
  while ((match = tRegex.exec(withoutPhonetic)) !== null) {
    parts.push(decodeXmlEntities(match[1]));
  }
  return parts.join("");
}

function parseSharedStrings(zip: PizZip): string[] {
  const sstFile = zip.file("xl/sharedStrings.xml");
  if (!sstFile) return [];

  const xml = sstFile.asText();
  const strings: string[] = [];
  const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let match: RegExpExecArray | null;
  while ((match = siRegex.exec(xml)) !== null) {
    strings.push(extractTextFromExcelStringBlock(match[1]));
  }
  return strings;
}

interface WorkbookSheetInfo {
  sheetIndex: number; // 1-based Excel worksheet index
  name: string;
  path: string;
}

function getOrderedWorksheets(zip: PizZip): WorkbookSheetInfo[] {
  const wbXml = zip.file("xl/workbook.xml")?.asText() ?? "";
  const relsXml = zip.file("xl/_rels/workbook.xml.rels")?.asText() ?? "";

  const relMap = new Map<string, string>();
  const relRegex = /<Relationship\b([^>]*?)\/?>/g;
  let relMatch: RegExpExecArray | null;
  while ((relMatch = relRegex.exec(relsXml)) !== null) {
    const attrs = relMatch[1];
    const id = /\bId="([^"]+)"/.exec(attrs)?.[1];
    const target = /\bTarget="([^"]+)"/.exec(attrs)?.[1];
    if (id && target) {
      const normalized = target
        .replace(/^\/+/, "")
        .replace(/^xl\//i, "");
      relMap.set(id, `xl/${normalized}`);
    }
  }

  const ordered: WorkbookSheetInfo[] = [];
  const sheetTagRegex = /<sheet\b([^>]*?)\/?>/g;
  let sheetMatch: RegExpExecArray | null;
  let index = 0;
  while ((sheetMatch = sheetTagRegex.exec(wbXml)) !== null) {
    index += 1;
    const attrs = sheetMatch[1];
    const name = decodeXmlEntities(/\bname="([^"]+)"/.exec(attrs)?.[1] ?? `Sheet${index}`);
    const rId = /\br:id="([^"]+)"/.exec(attrs)?.[1];
    const targetPath = rId ? relMap.get(rId) : undefined;
    if (targetPath && zip.file(targetPath)) {
      ordered.push({ sheetIndex: index, name, path: targetPath });
    }
  }

  if (ordered.length > 0) {
    return ordered;
  }

  // Fallback to numeric filename order if workbook.xml relationships could not be resolved
  return Object.keys(zip.files)
    .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = parseInt(/sheet(\d+)\.xml$/i.exec(a)?.[1] ?? "0", 10);
      const nb = parseInt(/sheet(\d+)\.xml$/i.exec(b)?.[1] ?? "0", 10);
      return na - nb;
    })
    .map((sheetPath, idx) => ({
      sheetIndex: idx + 1,
      name: `Sheet${idx + 1}`,
      path: sheetPath,
    }));
}

function getOrderedSheetPaths(zip: PizZip): string[] {
  return getOrderedWorksheets(zip).map((sheet) => sheet.path);
}

function walkSheetCellTexts(
  sheetXml: string,
  sharedStrings: string[],
  onText: (text: string) => void
): void {
  // Explicitly match both self-closing `<c .../>` and non-empty `<c ...>...</c>`
  // so empty merged/styled cells never swallow the following cell.
  const cellRegex = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
  let cellMatch: RegExpExecArray | null;

  while ((cellMatch = cellRegex.exec(sheetXml)) !== null) {
    const inner = cellMatch[2];
    if (inner === undefined) continue;

    const attrs = cellMatch[1];
    const typeMatch = /\bt="([^"]+)"/.exec(attrs);
    const cellType = typeMatch?.[1];

    if (cellType === "s") {
      const vMatch = /<v>(\d+)<\/v>/.exec(inner);
      if (vMatch) {
        const idx = parseInt(vMatch[1], 10);
        if (idx >= 0 && idx < sharedStrings.length) {
          onText(sharedStrings[idx]);
        }
      }
    } else if (cellType === "inlineStr") {
      const isMatch = /<is\b[^>]*>([\s\S]*?)<\/is>/.exec(inner);
      if (isMatch) {
        onText(extractTextFromExcelStringBlock(isMatch[1]));
      }
    } else if (cellType === "str") {
      const vMatch = /<v>([\s\S]*?)<\/v>/.exec(inner);
      if (vMatch) {
        onText(decodeXmlEntities(vMatch[1]));
      }
    }
  }
}

/**
 * Returns the 1-based Excel worksheet indices that contain at least one `{{variabel}}` tag.
 * Used during PDF export so huge auxiliary/reference sheets (e.g. "Ref Kode Wilayah") are skipped.
 */
export function getTaggedWorksheetIndices(arrayBuffer: ArrayBuffer): number[] {
  try {
    const zip = new PizZip(arrayBuffer.slice(0));
    const sharedStrings = parseSharedStrings(zip);
    const worksheets = getOrderedWorksheets(zip);
    const taggedIndices: number[] = [];

    for (const sheet of worksheets) {
      const sheetXml = zip.file(sheet.path)?.asText() ?? "";
      let hasTag = false;
      walkSheetCellTexts(sheetXml, sharedStrings, (text) => {
        if (!hasTag && /\{\{\s*[^{}]+?\s*\}\}/.test(text)) {
          hasTag = true;
        }
      });
      if (hasTag) {
        taggedIndices.push(sheet.sheetIndex);
      }
    }

    return taggedIndices;
  } catch {
    return [];
  }
}

function extractExcelPaperDimensions(
  zip: PizZip,
  sheetPaths: string[]
): PaperDimensions {
  const defaultA4: PaperDimensions = {
    widthMm: 210,
    heightMm: 297,
    orientation: "portrait",
    label: "A4",
  };

  if (sheetPaths.length === 0) return defaultA4;

  try {
    const sheetXml = zip.file(sheetPaths[0])?.asText() ?? "";
    const setupMatch = /<pageSetup\b([^>]*)\/?>/.exec(sheetXml);
    if (!setupMatch) return defaultA4;

    const attrs = setupMatch[1];
    const paperCode = /\bpaperSize="(\d+)"/.exec(attrs)?.[1];
    const orientAttr = /\borientation="([^"]+)"/.exec(attrs)?.[1];
    const isLandscape = orientAttr === "landscape";

    let baseW = 210;
    let baseH = 297;
    let label = "A4";

    if (paperCode === "1") {
      baseW = 215.9;
      baseH = 279.4;
      label = "Letter";
    } else if (paperCode === "5") {
      baseW = 215.9;
      baseH = 355.6;
      label = "Legal";
    } else if (paperCode === "14") {
      baseW = 215;
      baseH = 330;
      label = "F4 / Folio";
    } else if (paperCode === "11") {
      baseW = 148;
      baseH = 210;
      label = "A5";
    }

    return {
      widthMm: isLandscape ? baseH : baseW,
      heightMm: isLandscape ? baseW : baseH,
      orientation: isLandscape ? "landscape" : "portrait",
      label,
    };
  } catch {
    return defaultA4;
  }
}

/**
 * Scans an Excel `.xlsx` binary buffer using PizZip and detects all unique `{{variabel}}`
 * placeholders across all worksheets (both sharedStrings and inlineStr cells) in exact
 * row-by-row reading order without modifying the spreadsheet.
 */
export function parseXlsxTemplate(
  arrayBuffer: ArrayBuffer
): ParsedXlsxTemplate {
  let zip: PizZip;
  try {
    zip = new PizZip(arrayBuffer.slice(0));
  } catch {
    throw new Error(
      "File tidak dapat dibaca sebagai dokumen Excel (.xlsx) yang valid."
    );
  }

  if (!zip.file("xl/workbook.xml")) {
    throw new Error(
      "Struktur dokumen .xlsx tidak valid (xl/workbook.xml tidak ditemukan)."
    );
  }

  const sharedStrings = parseSharedStrings(zip);
  const sheetPaths = getOrderedSheetPaths(zip);
  const paperSize = extractExcelPaperDimensions(zip, sheetPaths);

  const seen = new Set<string>();
  const fields: string[] = [];

  const collectTags = (text: string) => {
    const tagRegex = /\{\{\s*([^{}]+?)\s*\}\}/g;
    let match: RegExpExecArray | null;
    while ((match = tagRegex.exec(text)) !== null) {
      const key = match[1].trim();
      if (!key) continue;
      if (/^[#/^~%]/.test(key)) continue;
      if (!seen.has(key)) {
        seen.add(key);
        fields.push(key);
      }
    }
  };

  // Walk each worksheet in exact cell reading order
  for (const sheetPath of sheetPaths) {
    const sheetXml = zip.file(sheetPath)?.asText() ?? "";
    walkSheetCellTexts(sheetXml, sharedStrings, collectTags);
  }

  // Fallback sweep across sharedStrings in case any string lives outside standard cell references
  for (const s of sharedStrings) {
    collectTags(s);
  }

  return {
    fields,
    paperSize,
    sheetCount: sheetPaths.length,
  };
}
