import Docxtemplater from "docxtemplater";
import PizZip from "pizzip";
import type {
  FieldDescriptor,
  FieldInputType,
  PaperDimensions,
} from "@/types/template";

const UPPERCASE_ACRONYMS = new Set([
  "nip",
  "nik",
  "npwp",
  "id",
  "rt",
  "rw",
  "hp",
  "wa",
  "sk",
  "pt",
  "cv",
  "ktp",
  "sim",
  "url",
  "pic",
  "hrd",
  "ceo",
  "cfo",
  "cto",
  "sppd",
  "spk",
  "mou",
  "pks",
  "po",
  "ppn",
  "pph",
  "st",
  "se",
  "sh",
  "mm",
  "wib",
  "wita",
  "wit",
]);

/**
 * Converts a variable key like "nama_penerima" or "nipPengirim"
 * into a human-friendly form label like "Nama Penerima" or "NIP Pengirim".
 */
export function formatFieldLabel(rawKey: string): string {
  const spaced = rawKey
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ");

  if (!spaced) return rawKey;

  return spaced
    .split(" ")
    .map((word) => {
      const lower = word.toLowerCase();
      if (UPPERCASE_ACRONYMS.has(lower)) {
        return word.toUpperCase();
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

/**
 * Infers the most suitable form control for a placeholder variable:
 * - contains "tanggal" / "tgl" / "date" -> date input
 * - contains "alamat" / "keterangan" / "catatan" / "deskripsi" / "uraian" / "pesan" / "agenda" / "isi" -> textarea
 * - otherwise -> text input
 */
export function inferFieldType(rawKey: string): FieldInputType {
  const lower = rawKey.toLowerCase();

  if (
    lower.includes("tanggal") ||
    lower.includes("tgl") ||
    lower.includes("date")
  ) {
    return "date";
  }

  if (
    lower.includes("alamat") ||
    lower.includes("keterangan") ||
    lower.includes("catatan") ||
    lower.includes("deskripsi") ||
    lower.includes("uraian") ||
    lower.includes("pesan") ||
    lower.includes("agenda") ||
    lower.includes("isi_surat")
  ) {
    return "textarea";
  }

  return "text";
}

export function buildFieldDescriptors(keys: string[]): FieldDescriptor[] {
  return keys.map((key) => {
    const label = formatFieldLabel(key);
    const type = inferFieldType(key);
    const placeholder =
      type === "date"
        ? `Pilih ${label.toLowerCase()}`
        : type === "textarea"
          ? `Tuliskan ${label.toLowerCase()} secara lengkap...`
          : `Masukkan ${label.toLowerCase()}...`;

    return {
      key,
      label,
      type,
      placeholder,
    };
  });
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getFutureIso(daysAhead: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Returns true when a template variable key is written in ALL CAPS
 * (e.g. `NAMA_INSTANSI`, `KAB_KOTA`), indicating uppercase styling in the template.
 */
export function isAllCapsVariableKey(key: string): boolean {
  return /[A-Z]/.test(key) && !/[a-z]/.test(key);
}

/**
 * Generates realistic Indonesian formal-letter dummy data for rapid preview testing.
 */
export function generateDummyData(
  fields: FieldDescriptor[]
): Record<string, string> {
  const result: Record<string, string> = {};

  for (const field of fields) {
    const key = field.key.toLowerCase();

    if (field.type === "date") {
      if (key.includes("acara") || key.includes("pelaksanaan") || key.includes("rapat")) {
        result[field.key] = getFutureIso(5);
      } else {
        result[field.key] = getTodayIso();
      }
      continue;
    }

    let value: string;
    if (key.includes("kab_kota") || key.includes("kabupaten")) {
      value = "Kabupaten Bandung";
    } else if (key.includes("nomor_bast")) {
      value = "470/018/BAST-DWH/XII/2026";
    } else if (key.includes("nomor") || key.includes("no_surat")) {
      value = "400.8.2.3/042/DISDUKCAPIL/2026";
    } else if (key.includes("lampiran")) {
      value = "1 (Satu) Berkas";
    } else if (key.includes("perihal") || key.includes("hal") || key.includes("subjek")) {
      value = "Permohonan Penggantian User ID Administrator DWH Terpusat";
    } else if (key.includes("kota") || key.includes("tempat_surat")) {
      value = "Jakarta";
    } else if (key.includes("alamat")) {
      value = "Jl Raya Soreang Km 17 Kabupaten Bandung Jawa Barat 40911";
    } else if (key.includes("jabatan_pejabat_terdahulu")) {
      value = "Kepala Bidang Pengelolaan Informasi Administrasi Kependudukan";
    } else if (key.includes("jabatan_pejabat_terbaru")) {
      value = "Kepala Dinas Kependudukan dan Pencatatan Sipil";
    } else if (key.includes("nama_pejabat_terdahulu")) {
      value = "Ahmad Supriatna";
    } else if (key.includes("nama_pejabat_terbaru")) {
      value = "Budi Santoso";
    } else if (key.includes("jabatan_penerima")) {
      value = "Kepala Divisi Pengembangan Bisnis";
    } else if (key.includes("jabatan_pengirim")) {
      value = "Direktur Operasional & Administrasi";
    } else if (key.includes("jabatan")) {
      value = "Kepala Bidang PIAK";
    } else if (key.includes("nip")) {
      value = "198804122015031004";
    } else if (key.includes("nik")) {
      value = "3204011204880005";
    } else if (key.includes("waktu") || key.includes("jam") || key.includes("pukul")) {
      value = "09.30 WIB – 12.00 WIB";
    } else if (key.includes("tempat") || key.includes("lokasi") || key.includes("ruang")) {
      value = "Ruang Rapat Nusantara Lt. 12";
    } else if (key.includes("agenda")) {
      value =
        "Evaluasi pencapaian target operasional tahun berjalan dan penyelarasan rencana kerja strategis kuartal pertama.";
    } else if (key.includes("keterangan") || key.includes("catatan")) {
      value =
        "Mohon kesediaan Bapak/Ibu untuk membawa laporan ringkasan kinerja divisi dan melakukan konfirmasi kehadiran paling lambat H-1 sebelum acara.";
    } else if (key.includes("nama_penerima") || key.includes("penerima") || key.includes("kepada")) {
      value = "Budi Santoso";
    } else if (key.includes("nama_pengirim") || key.includes("pengirim") || key.includes("penandatangan")) {
      value = "Rina Kusumawardhani";
    } else if (key.includes("instansi") || key.includes("perusahaan") || key.includes("organisasi")) {
      value = "Dinas Kependudukan dan Pencatatan Sipil";
    } else if (key.includes("email")) {
      value = "admin.dwh@dukcapil.go.id";
    } else if (key.includes("telepon") || key.includes("telp") || key.includes("hp") || key.includes("wa")) {
      value = "081288904510";
    } else if (key.includes("nominal") || key.includes("biaya") || key.includes("gaji") || key.includes("harga")) {
      value = "Rp 12.500.000,-";
    } else if (key.includes("nama")) {
      value = "Andi Pratama Wijaya";
    } else if (field.type === "textarea") {
      value = `Informasi detail mengenai ${field.label.toLowerCase()} sesuai kebutuhan dokumen resmi.`;
    } else {
      value = `Contoh ${field.label}`;
    }

    result[field.key] = isAllCapsVariableKey(field.key)
      ? value.toUpperCase()
      : value;
  }

  return result;
}

/**
 * Detects the paper size (width, height in mm & orientation) from word/document.xml <w:pgSz>.
 */
export function extractPaperDimensions(zip: PizZip): PaperDimensions {
  const defaultA4: PaperDimensions = {
    widthMm: 210,
    heightMm: 297,
    orientation: "portrait",
    label: "A4",
  };

  try {
    const docFile = zip.file("word/document.xml");
    if (!docFile) return defaultA4;

    const xml = docFile.asText();
    const pgSzMatch = /<w:pgSz\b([^>]*)\/?>/.exec(xml);
    if (!pgSzMatch) return defaultA4;

    const attrs = pgSzMatch[1];
    const wMatch = /\bw:w="(\d+)"/.exec(attrs);
    const hMatch = /\bw:h="(\d+)"/.exec(attrs);
    const orientMatch = /\bw:orient="([^"]+)"/.exec(attrs);

    if (!wMatch || !hMatch) return defaultA4;

    const twipsW = parseInt(wMatch[1], 10);
    const twipsH = parseInt(hMatch[1], 10);
    if (!twipsW || !twipsH) return defaultA4;

    const widthMm = Math.round(((twipsW / 1440) * 25.4) * 10) / 10;
    const heightMm = Math.round(((twipsH / 1440) * 25.4) * 10) / 10;
    const orientation: "portrait" | "landscape" =
      orientMatch?.[1] === "landscape" || widthMm > heightMm
        ? "landscape"
        : "portrait";

    const shortSide = Math.min(widthMm, heightMm);
    const longSide = Math.max(widthMm, heightMm);

    let label = "Custom";
    if (Math.abs(shortSide - 210) <= 2 && Math.abs(longSide - 297) <= 2) {
      label = "A4";
    } else if (Math.abs(shortSide - 215.9) <= 2 && Math.abs(longSide - 279.4) <= 2) {
      label = "Letter";
    } else if (
      (Math.abs(shortSide - 215) <= 3 || Math.abs(shortSide - 210) <= 3) &&
      Math.abs(longSide - 330) <= 4
    ) {
      label = "F4 / Folio";
    } else if (Math.abs(shortSide - 215.9) <= 2 && Math.abs(longSide - 355.6) <= 2) {
      label = "Legal";
    } else if (Math.abs(shortSide - 148) <= 2 && Math.abs(longSide - 210) <= 2) {
      label = "A5";
    }

    return {
      widthMm,
      heightMm,
      orientation,
      label,
    };
  } catch {
    return defaultA4;
  }
}

/**
 * Fallback paragraph text extractor that merges fragmented <w:t> XML runs inside each <w:p>,
 * ensuring tags like <w:t>{{</w:t><w:t>nama_field</w:t><w:t>}}</w:t> are still detected.
 */
function extractParagraphTextFromXml(xml: string): string {
  const paragraphs: string[] = [];
  const pRegex = /<w:p\b[\s\S]*?<\/w:p>/g;
  let pMatch: RegExpExecArray | null;

  while ((pMatch = pRegex.exec(xml)) !== null) {
    const pXml = pMatch[0];
    const texts: string[] = [];
    const tRegex = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRegex.exec(pXml)) !== null) {
      texts.push(tMatch[1]);
    }
    if (texts.length > 0) {
      paragraphs.push(texts.join(""));
    }
  }

  return paragraphs.join("\n");
}

function collectOrderedXmlTargets(zip: PizZip): string[] {
  const allNames = Object.keys(zip.files);
  const headers = allNames
    .filter((name) => /^word\/header\d*\.xml$/i.test(name))
    .sort();
  const footers = allNames
    .filter((name) => /^word\/footer\d*\.xml$/i.test(name))
    .sort();
  const extras = allNames
    .filter((name) => /^word\/(footnotes|endnotes)\.xml$/i.test(name))
    .sort();

  const targets: string[] = [...headers];
  if (zip.file("word/document.xml")) {
    targets.push("word/document.xml");
  }
  targets.push(...footers, ...extras);
  return targets;
}

export interface ParsedDocxTemplate {
  fields: string[];
  paperSize: PaperDimensions;
}

/**
 * Validates a .docx binary buffer using PizZip & Docxtemplater,
 * extracts all unique {{variable}} placeholders in document reading order,
 * and reads the page dimensions.
 */
export function parseDocxTemplate(
  arrayBuffer: ArrayBuffer
): ParsedDocxTemplate {
  let zip: PizZip;
  try {
    zip = new PizZip(arrayBuffer.slice(0));
  } catch {
    throw new Error(
      "File tidak dapat dibaca sebagai dokumen Word (.docx) yang valid."
    );
  }

  if (!zip.file("word/document.xml")) {
    throw new Error(
      "Struktur dokumen .docx tidak valid (word/document.xml tidak ditemukan)."
    );
  }

  const paperSize = extractPaperDimensions(zip);
  const xmlTargets = collectOrderedXmlTargets(zip);
  const seen = new Set<string>();
  const fields: string[] = [];

  const collectFromText = (text: string) => {
    const tagRegex = /\{\{\s*([^{}]+?)\s*\}\}/g;
    let match: RegExpExecArray | null;
    while ((match = tagRegex.exec(text)) !== null) {
      const rawTag = match[1].trim();
      if (!rawTag) continue;
      // Skip loop/conditional control markers like #items, /items, ^items
      if (/^[#/^~%]/.test(rawTag)) continue;
      if (!seen.has(rawTag)) {
        seen.add(rawTag);
        fields.push(rawTag);
      }
    }
  };

  let doc: Docxtemplater | null = null;
  try {
    doc = new Docxtemplater(zip, {
      delimiters: { start: "{{", end: "}}" },
      paragraphLoop: false,
      linebreaks: true,
    });
  } catch {
    doc = null;
  }

  for (const target of xmlTargets) {
    let text = "";
    if (doc) {
      try {
        text = doc.getFullText(target);
      } catch {
        text = "";
      }
    }
    if (!text) {
      const file = zip.file(target);
      if (file) {
        text = extractParagraphTextFromXml(file.asText());
      }
    }
    collectFromText(text);
  }

  return {
    fields,
    paperSize,
  };
}
