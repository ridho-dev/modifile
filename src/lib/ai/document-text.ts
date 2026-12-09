import PizZip from "pizzip";
import {
  decodeXmlEntities,
  extractTextFromExcelStringBlock,
} from "@/lib/xlsx/parser";

function extractTextFromWordParagraph(pXml: string): string {
  // Replace explicit line breaks & tabs inside paragraphs before collecting <w:t>
  const normalized = pXml
    .replace(/<w:tab\b[^>]*\/>/g, "\t")
    .replace(/<w:br\b[^>]*\/>/g, "\n");

  const parts: string[] = [];
  const tokenRegex = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>|\n|\t/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(normalized)) !== null) {
    if (match[1] !== undefined) {
      parts.push(decodeXmlEntities(match[1]));
    } else {
      parts.push(match[0]);
    }
  }
  return parts.join("").replace(/[ \t]+/g, " ").trim();
}

function extractStructuredWordXml(xml: string): string {
  // Process top-level tables (<w:tbl>) and standalone paragraphs in order
  // so key-value tables like `Nama | : | Budi Santoso` stay clearly aligned.
  const lines: string[] = [];
  const blockRegex = /<w:tbl\b[\s\S]*?<\/w:tbl>|<w:p\b[\s\S]*?<\/w:p>/g;
  let blockMatch: RegExpExecArray | null;

  while ((blockMatch = blockRegex.exec(xml)) !== null) {
    const block = blockMatch[0];
    if (block.startsWith("<w:tbl")) {
      const rowRegex = /<w:tr\b[\s\S]*?<\/w:tr>/g;
      let rowMatch: RegExpExecArray | null;
      while ((rowMatch = rowRegex.exec(block)) !== null) {
        const cells: string[] = [];
        const cellRegex = /<w:tc\b[\s\S]*?<\/w:tc>/g;
        let cellMatch: RegExpExecArray | null;
        while ((cellMatch = cellRegex.exec(rowMatch[0])) !== null) {
          const cellParas: string[] = [];
          const pRegex = /<w:p\b[\s\S]*?<\/w:p>/g;
          let pMatch: RegExpExecArray | null;
          while ((pMatch = pRegex.exec(cellMatch[0])) !== null) {
            const txt = extractTextFromWordParagraph(pMatch[0]);
            if (txt) cellParas.push(txt);
          }
          cells.push(cellParas.join(" / "));
        }
        const nonEmpty = cells.some((c) => c.length > 0);
        if (nonEmpty) {
          lines.push(cells.join(" | "));
        }
      }
    } else {
      const txt = extractTextFromWordParagraph(block);
      if (txt) lines.push(txt);
    }
  }

  return lines.join("\n");
}

/**
 * Extracts readable text (including headers, tables, body, and footers) from an incoming `.docx` letter.
 */
export function extractPlainTextFromDocxBuffer(buffer: Buffer): string {
  const zip = new PizZip(buffer);
  const allNames = Object.keys(zip.files);

  const headers = allNames
    .filter((n) => /^word\/header\d*\.xml$/i.test(n))
    .sort();
  const footers = allNames
    .filter((n) => /^word\/footer\d*\.xml$/i.test(n))
    .sort();

  const orderedParts: string[] = [...headers];
  if (zip.file("word/document.xml")) {
    orderedParts.push("word/document.xml");
  }
  orderedParts.push(...footers);

  const sections: string[] = [];
  for (const partName of orderedParts) {
    const file = zip.file(partName);
    if (!file) continue;
    const text = extractStructuredWordXml(file.asText());
    if (text) {
      sections.push(text);
    }
  }

  return sections.join("\n\n").slice(0, 45_000);
}

/**
 * Extracts readable tabular rows from an incoming `.xlsx` spreadsheet.
 * Caps very large auxiliary sheets (e.g. regional code lookup tables) to keep AI prompts concise.
 */
export function extractPlainTextFromXlsxBuffer(buffer: Buffer): string {
  const zip = new PizZip(buffer);

  // Parse sharedStrings.xml
  const sharedStrings: string[] = [];
  const sstFile = zip.file("xl/sharedStrings.xml");
  if (sstFile) {
    const sstXml = sstFile.asText();
    const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
    let siMatch: RegExpExecArray | null;
    while ((siMatch = siRegex.exec(sstXml)) !== null) {
      sharedStrings.push(extractTextFromExcelStringBlock(siMatch[1]));
    }
  }

  // Resolve sheet names & paths in workbook order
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
      relMap.set(id, `xl/${target.replace(/^\/+/, "").replace(/^xl\//i, "")}`);
    }
  }

  const sheets: Array<{ name: string; path: string }> = [];
  const sheetTagRegex = /<sheet\b([^>]*?)\/?>/g;
  let sMatch: RegExpExecArray | null;
  while ((sMatch = sheetTagRegex.exec(wbXml)) !== null) {
    const attrs = sMatch[1];
    const name = decodeXmlEntities(/\bname="([^"]+)"/.exec(attrs)?.[1] ?? "Sheet");
    const rId = /\br:id="([^"]+)"/.exec(attrs)?.[1];
    const targetPath = rId ? relMap.get(rId) : undefined;
    if (targetPath && zip.file(targetPath)) {
      sheets.push({ name, path: targetPath });
    }
  }

  if (sheets.length === 0) {
    const fallback = Object.keys(zip.files)
      .filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(n))
      .sort();
    for (const p of fallback) {
      sheets.push({ name: p, path: p });
    }
  }

  const MAX_ROWS_PER_SHEET = 150;
  const outputSections: string[] = [];

  for (const sheet of sheets) {
    const xml = zip.file(sheet.path)?.asText() ?? "";
    const rowLines: string[] = [];
    const rowRegex = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
    let rowMatch: RegExpExecArray | null;
    let truncated = false;

    while ((rowMatch = rowRegex.exec(xml)) !== null) {
      const cells: string[] = [];
      const cellRegex = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
      let cMatch: RegExpExecArray | null;
      while ((cMatch = cellRegex.exec(rowMatch[1])) !== null) {
        const inner = cMatch[2];
        if (inner === undefined) continue;
        const attrs = cMatch[1];
        const ref = /\br="([^"]+)"/.exec(attrs)?.[1] ?? "";
        const type = /\bt="([^"]+)"/.exec(attrs)?.[1] ?? "";

        let val = "";
        if (type === "s") {
          const idxStr = /<v>(\d+)<\/v>/.exec(inner)?.[1];
          if (idxStr !== undefined) {
            val = sharedStrings[parseInt(idxStr, 10)] ?? "";
          }
        } else if (type === "inlineStr") {
          const isInner = /<is\b[^>]*>([\s\S]*?)<\/is>/.exec(inner)?.[1];
          if (isInner) val = extractTextFromExcelStringBlock(isInner);
        } else {
          const vInner = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
          if (vInner !== undefined) val = decodeXmlEntities(vInner);
        }

        const cleaned = val.replace(/\s+/g, " ").trim();
        if (cleaned) {
          cells.push(ref ? `${ref}: ${cleaned}` : cleaned);
        }
      }

      if (cells.length > 0) {
        if (rowLines.length >= MAX_ROWS_PER_SHEET) {
          truncated = true;
          break;
        }
        rowLines.push(cells.join(" | "));
      }
    }

    if (rowLines.length > 0) {
      outputSections.push(
        `[Sheet: ${sheet.name}]\n${rowLines.join("\n")}${
          truncated ? "\n... (baris referensi lainnya dilewati)" : ""
        }`
      );
    }
  }

  return outputSections.join("\n\n").slice(0, 45_000);
}
