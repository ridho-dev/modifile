import Docxtemplater from "docxtemplater";
import PizZip from "pizzip";
import { formatIndonesianDate, sanitizeFileName } from "@/lib/utils";
import type { FieldDescriptor } from "@/types/template";
import { saveBlobWithFileSaver } from "./save-file";

const XML_PARTS_PATTERN =
  /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/i;

/**
 * Prepares the template data dictionary, formatting ISO date values (YYYY-MM-DD)
 * into formal Indonesian readable dates (e.g. "2 Desember 2026") while keeping
 * manually typed strings untouched.
 */
export function prepareTemplateData(
  values: Record<string, string>,
  fields: FieldDescriptor[]
): Record<string, string> {
  const prepared: Record<string, string> = {};

  for (const field of fields) {
    const rawValue = values[field.key] ?? "";
    const trimmed = rawValue.trim();

    if (!trimmed) {
      prepared[field.key] = "";
      continue;
    }

    if (field.type === "date" && /^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      prepared[field.key] = formatIndonesianDate(trimmed);
    } else {
      prepared[field.key] = rawValue;
    }
  }

  return prepared;
}

/**
 * Surgically replaces ONLY `{{variable}}` placeholders inside the original `.docx` archive.
 * - Any XML part (e.g. Kop Surat header, TTE footer) containing zero `{{` tags is restored
 *   byte-for-byte identical to the uploaded file.
 * - `paragraphLoop: false` guarantees paragraph structures, tables, margins, drawings,
 *   fonts, images, and TTE elements are never altered or removed.
 */
export function renderFilledDocxBuffer(
  templateBuffer: ArrayBuffer,
  values: Record<string, string>,
  fields: FieldDescriptor[]
): ArrayBuffer {
  const zip = new PizZip(templateBuffer.slice(0));
  const data = prepareTemplateData(values, fields);

  // Snapshot every XML part that has no `{{` placeholder so we can restore it byte-exact
  const untouchedXmlSnapshots = new Map<string, string>();
  for (const fileName of Object.keys(zip.files)) {
    if (!XML_PARTS_PATTERN.test(fileName)) continue;
    const entry = zip.file(fileName);
    if (!entry) continue;
    const rawXml = entry.asText();
    const plainText = rawXml.replace(/<[^>]+>/g, "");
    if (!plainText.includes("{{")) {
      untouchedXmlSnapshots.set(fileName, rawXml);
    }
  }

  const doc = new Docxtemplater(zip, {
    delimiters: { start: "{{", end: "}}" },
    paragraphLoop: false,
    linebreaks: true,
    parser(tag: string) {
      const cleanKey = tag.trim();
      return {
        get(scope: Record<string, unknown>) {
          if (cleanKey === ".") return scope;
          return scope[cleanKey];
        },
      };
    },
    nullGetter() {
      return "";
    },
  });

  try {
    doc.render(data);
  } catch (err: unknown) {
    const docxErr = err as {
      properties?: { errors?: Array<{ properties?: { explanation?: string } }> };
      message?: string;
    };
    const firstExplanation =
      docxErr?.properties?.errors?.[0]?.properties?.explanation;
    if (firstExplanation) {
      throw new Error(
        `Terjadi kesalahan format tag {{...}} di dalam file Word: ${firstExplanation}`
      );
    }
    throw err;
  }

  const outputZip = doc.getZip();

  // Restore exact untouched XML files (kop surat header, TTE footer, etc.)
  for (const [fileName, rawXml] of untouchedXmlSnapshots.entries()) {
    outputZip.file(fileName, rawXml);
  }

  const outUint8 = outputZip.generate({
    type: "uint8array",
    compression: "DEFLATE",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });

  const result = new ArrayBuffer(outUint8.byteLength);
  new Uint8Array(result).set(outUint8);
  return result;
}

/**
 * Generates a filled `.docx` file preserving 100% of original layout, fonts,
 * kop surat, images, and TTE, then triggers download via `file-saver`.
 */
export async function downloadFilledDocx(params: {
  templateBuffer: ArrayBuffer;
  outputName: string;
  values: Record<string, string>;
  fields: FieldDescriptor[];
}): Promise<string> {
  const filledBuffer = renderFilledDocxBuffer(
    params.templateBuffer,
    params.values,
    params.fields
  );

  const blob = new Blob([filledBuffer], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });

  const baseName = params.outputName.replace(/\.docx$/i, "");
  const fileName = `${sanitizeFileName(baseName)}.docx`;
  await saveBlobWithFileSaver(blob, fileName);

  return fileName;
}

/**
 * Downloads the raw unmodified `.docx` template file.
 */
export async function downloadRawDocx(
  templateBuffer: ArrayBuffer,
  fileName: string
): Promise<void> {
  const blob = new Blob([templateBuffer.slice(0)], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
  await saveBlobWithFileSaver(
    blob,
    fileName.endsWith(".docx") ? fileName : `${fileName}.docx`
  );
}
