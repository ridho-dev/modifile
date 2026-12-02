import PizZip from "pizzip";
import { prepareTemplateData } from "@/lib/docx/generator";
import { saveBlobWithFileSaver } from "@/lib/docx/save-file";
import { sanitizeFileName } from "@/lib/utils";
import type { FieldDescriptor } from "@/types/template";
import {
  decodeXmlEntities,
  escapeXmlEntities,
  extractTextFromExcelStringBlock,
} from "./parser";

const TAG_REGEX = /\{\{\s*([^{}]+?)\s*\}\}/g;

function replaceTagsInPlainText(
  text: string,
  data: Record<string, string>
): string {
  return text.replace(TAG_REGEX, (_, rawKey: string) => {
    const key = rawKey.trim();
    return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : "";
  });
}

/**
 * Ensures a `<t ...>` opening tag carries `xml:space="preserve"` so leading/trailing
 * spaces and line breaks inside replaced Excel cell values are faithfully preserved.
 */
function ensureSpacePreserve(openTag: string): string {
  if (/xml:space\s*=/.test(openTag)) return openTag;
  return openTag.replace(/^<t\b/, '<t xml:space="preserve"');
}

/**
 * Surgically replaces `{{...}}` placeholders inside an Excel `<si>...</si>` or `<is>...</is>`
 * block while preserving 100% of run formatting (`<rPr>`), fonts, colors, and borders.
 */
function replaceTagsInExcelStringBlock(
  fullBlockXml: string,
  data: Record<string, string>
): string {
  const mergedText = extractTextFromExcelStringBlock(fullBlockXml);
  if (!mergedText.includes("{{")) {
    return fullBlockXml;
  }

  // Collect all <t> nodes inside the block (excluding phonetic <rPh> sections)
  interface TNode {
    start: number;
    end: number;
    openTag: string;
    decoded: string;
  }

  // Track ranges of <rPh>...</rPh> so we never touch phonetic annotations
  const excludedRanges: Array<[number, number]> = [];
  const rPhRegex = /<rPh\b[\s\S]*?<\/rPh>/g;
  let rPhMatch: RegExpExecArray | null;
  while ((rPhMatch = rPhRegex.exec(fullBlockXml)) !== null) {
    excludedRanges.push([rPhMatch.index, rPhMatch.index + rPhMatch[0].length]);
  }

  const isExcluded = (pos: number) =>
    excludedRanges.some(([s, e]) => pos >= s && pos < e);

  const tNodes: TNode[] = [];
  const tRegex = /(<t\b[^>]*>)([\s\S]*?)<\/t>/g;
  let tMatch: RegExpExecArray | null;
  while ((tMatch = tRegex.exec(fullBlockXml)) !== null) {
    if (isExcluded(tMatch.index)) continue;
    tNodes.push({
      start: tMatch.index,
      end: tMatch.index + tMatch[0].length,
      openTag: tMatch[1],
      decoded: decodeXmlEntities(tMatch[2]),
    });
  }

  if (tNodes.length === 0) return fullBlockXml;

  // Fast path: if every `{{` and `}}` is self-contained inside individual <t> nodes,
  // replace inside each <t> individually to preserve all per-run formatting.
  const hasSplitTagAcrossRuns = tNodes.some((node) => {
    const opens = (node.decoded.match(/\{\{/g) ?? []).length;
    const closes = (node.decoded.match(/\}\}/g) ?? []).length;
    return opens !== closes;
  });

  const newTexts = tNodes.map((n) => n.decoded);

  if (!hasSplitTagAcrossRuns) {
    for (let i = 0; i < newTexts.length; i++) {
      if (newTexts[i].includes("{{")) {
        newTexts[i] = replaceTagsInPlainText(newTexts[i], data);
      }
    }
  } else {
    // Run-aware replacement for tags split across multiple <r><t> elements
    const spans: Array<{ nodeIndex: number; startOffset: number; endOffset: number }> = [];
    let cursor = 0;
    let combined = "";
    for (let i = 0; i < tNodes.length; i++) {
      const txt = tNodes[i].decoded;
      spans.push({
        nodeIndex: i,
        startOffset: cursor,
        endOffset: cursor + txt.length,
      });
      combined += txt;
      cursor += txt.length;
    }

    // Apply replacements from end to start so offsets stay exact
    const matches: Array<{ start: number; end: number; replacement: string }> = [];
    const scanRegex = /\{\{\s*([^{}]+?)\s*\}\}/g;
    let m: RegExpExecArray | null;
    while ((m = scanRegex.exec(combined)) !== null) {
      const key = m[1].trim();
      const replacement = Object.prototype.hasOwnProperty.call(data, key)
        ? data[key]
        : "";
      matches.push({
        start: m.index,
        end: m.index + m[0].length,
        replacement,
      });
    }

    for (let mi = matches.length - 1; mi >= 0; mi--) {
      const { start, end, replacement } = matches[mi];
      let inserted = false;

      for (const span of spans) {
        if (span.endOffset <= start || span.startOffset >= end) continue;
        const localStart = Math.max(0, start - span.startOffset);
        const localEnd = Math.min(
          span.endOffset - span.startOffset,
          end - span.startOffset
        );
        const cur = newTexts[span.nodeIndex];
        if (!inserted) {
          newTexts[span.nodeIndex] =
            cur.slice(0, localStart) + replacement + cur.slice(localEnd);
          inserted = true;
        } else {
          newTexts[span.nodeIndex] =
            cur.slice(0, localStart) + cur.slice(localEnd);
        }
      }
    }
  }

  // Reconstruct block XML from right to left so indices stay valid
  let result = fullBlockXml;
  for (let i = tNodes.length - 1; i >= 0; i--) {
    const node = tNodes[i];
    if (newTexts[i] === node.decoded) continue;
    const escaped = escapeXmlEntities(newTexts[i]);
    const open = ensureSpacePreserve(node.openTag);
    const replacementXml = `${open}${escaped}</t>`;
    result = result.slice(0, node.start) + replacementXml + result.slice(node.end);
  }

  return result;
}

/**
 * Losslessly replaces ONLY `{{variabel}}` placeholders in an Excel `.xlsx` binary buffer.
 * Leaves all styles, borders, column widths, row heights, merged cells, formulas,
 * drawings, logos, headers/footers, and untouched worksheets 100% intact.
 */
export function renderFilledXlsxBuffer(
  templateBuffer: ArrayBuffer,
  values: Record<string, string>,
  fields: FieldDescriptor[]
): ArrayBuffer {
  const zip = new PizZip(templateBuffer.slice(0));
  const data = prepareTemplateData(values, fields);

  // 1. Replace inside xl/sharedStrings.xml if present and contains `{{`
  const sstFile = zip.file("xl/sharedStrings.xml");
  if (sstFile) {
    const sstXml = sstFile.asText();
    if (sstXml.includes("{{")) {
      const updatedSst = sstXml.replace(
        /<si\b[^>]*>[\s\S]*?<\/si>/g,
        (siBlock) => replaceTagsInExcelStringBlock(siBlock, data)
      );
      if (updatedSst !== sstXml) {
        zip.file("xl/sharedStrings.xml", updatedSst);
      }
    }
  }

  // 2. Replace inline strings (<is>...</is>) inside worksheets that contain `{{`
  for (const fileName of Object.keys(zip.files)) {
    if (!/^xl\/worksheets\/sheet\d+\.xml$/i.test(fileName)) continue;
    const sheetFile = zip.file(fileName);
    if (!sheetFile) continue;
    const sheetXml = sheetFile.asText();
    if (!sheetXml.includes("{{")) continue;

    const updatedSheet = sheetXml.replace(
      /<is\b[^>]*>[\s\S]*?<\/is>/g,
      (isBlock) => replaceTagsInExcelStringBlock(isBlock, data)
    );
    if (updatedSheet !== sheetXml) {
      zip.file(fileName, updatedSheet);
    }
  }

  const outUint8 = zip.generate({
    type: "uint8array",
    compression: "DEFLATE",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  const result = new ArrayBuffer(outUint8.byteLength);
  new Uint8Array(result).set(outUint8);
  return result;
}

/**
 * Generates a filled `.xlsx` file preserving 100% of original spreadsheet styling,
 * borders, formulas, and layout, then triggers download via `file-saver`.
 */
export async function downloadFilledXlsx(params: {
  templateBuffer: ArrayBuffer;
  outputName: string;
  values: Record<string, string>;
  fields: FieldDescriptor[];
}): Promise<string> {
  const filledBuffer = renderFilledXlsxBuffer(
    params.templateBuffer,
    params.values,
    params.fields
  );

  const blob = new Blob([filledBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  const baseName = params.outputName.replace(/\.xlsx$/i, "");
  const fileName = `${sanitizeFileName(baseName)}.xlsx`;
  await saveBlobWithFileSaver(blob, fileName);

  return fileName;
}
