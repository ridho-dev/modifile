import { isAllCapsVariableKey } from "@/lib/docx/parser";
import type {
  ExtractFieldSpec,
  ExtractSuratResponse,
  GeminiModelId,
} from "./types";

export type GeminiInputPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

const EMPTY_SENTINELS = new Set([
  "",
  "-",
  "--",
  "---",
  "—",
  "–",
  "n/a",
  "na",
  "null",
  "none",
  "undefined",
  "kosong",
  "tidak ada",
  "tidak ditemukan",
  "tidak tersedia",
  "tidak diketahui",
  "belum ada",
  "belum diketahui",
  "unknown",
  "[kosong]",
  "(kosong)",
]);

const INDONESIAN_MONTH_MAP: Record<string, string> = {
  januari: "01",
  jan: "01",
  februari: "02",
  feb: "02",
  pebruari: "02",
  maret: "03",
  mar: "03",
  april: "04",
  apr: "04",
  mei: "05",
  juni: "06",
  jun: "06",
  juli: "07",
  jul: "07",
  agustus: "08",
  agu: "08",
  agt: "08",
  september: "09",
  sep: "09",
  sept: "09",
  oktober: "10",
  okt: "10",
  oct: "10",
  november: "11",
  nov: "11",
  nopember: "11",
  desember: "12",
  des: "12",
  dec: "12",
};

/**
 * Normalizes common Indonesian or numeric date strings (e.g. "2 Desember 2026" or "02/12/2026")
 * into ISO `YYYY-MM-DD` so `<input type="date">` works seamlessly.
 */
function normalizeDateValue(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(trimmed);
  if (dmy) {
    const d = dmy[1].padStart(2, "0");
    const m = dmy[2].padStart(2, "0");
    const y = dmy[3];
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${m}-${d}`;
    }
  }

  // e.g. "12 Oktober 2026" or "Bandung, 12 Oktober 2026"
  const indoMatch = /(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/.exec(trimmed);
  if (indoMatch) {
    const day = indoMatch[1].padStart(2, "0");
    const monthKey = indoMatch[2].toLowerCase();
    const year = indoMatch[3];
    const month = INDONESIAN_MONTH_MAP[monthKey];
    if (month && Number(day) >= 1 && Number(day) <= 31) {
      return `${year}-${month}-${day}`;
    }
  }

  return trimmed;
}

function buildFieldSchemaHint(
  field: ExtractFieldSpec,
  allFieldKeysLower: Set<string>
): string {
  const k = field.key.toLowerCase();
  const isAllCaps = isAllCapsVariableKey(field.key);
  const hasSeparateKabKota =
    allFieldKeysLower.has("kab_kota") || allFieldKeysLower.has("kabupaten");
  const capsNote = isAllCaps ? " Tulis dalam HURUF KAPITAL SEMUA." : "";

  if (field.type === "date") {
    return `Tanggal (${field.label}) dari kepala surat masuk dalam format YYYY-MM-DD (contoh: "Solok, 30 September 2026" -> "2026-09-30"). Wajib "" jika tidak tertulis di dokumen.`;
  }
  if (k.includes("kab_kota") || k.includes("kabupaten")) {
    return `Nama Kabupaten/Kota daerah asal pengirim surat lengkap dengan awalan Kabupaten/Kota (contoh: "Kabupaten Solok" atau "Kota Jambi"), bukan alamat jalan.${capsNote} Wajib "" jika tidak ditemukan.`;
  }
  if (k.includes("nama_instansi") || k.includes("instansi")) {
    return hasSeparateKabKota
      ? `Nama dinas/instansi daerah pengirim TANPA mengulang nama Kabupaten/Kota karena sudah ada kolom Kab_Kota terpisah (contoh: "Dinas Kependudukan dan Pencatatan Sipil", BUKAN "Dinas Kependudukan dan Pencatatan Sipil Kabupaten Solok").${capsNote} Wajib "" jika tidak ditemukan.`
      : `Nama dinas/instansi daerah pengirim surat (contoh: "Dinas Kependudukan dan Pencatatan Sipil").${capsNote} Wajib "" jika tidak ditemukan.`;
  }
  if (k.includes("nomor_surat") || k === "nomor") {
    return `Nomor surat resmi yang tertulis pada kepala surat masuk. Wajib "" jika tidak ditemukan.`;
  }
  if (k.includes("perihal") || k === "hal") {
    return `Perihal / Hal surat masuk secara lengkap dalam satu baris rapi (gabungkan jika terpotong ke baris berikutnya). Wajib "" jika tidak ditemukan.`;
  }
  if (k.includes("nama_pejabat_terdahulu")) {
    return `Nama lengkap pejabat/admin/user LAMA (bagian "Semula" / yang diganti/dinonaktifkan). Wajib "" jika tidak disebutkan di surat.`;
  }
  if (k.includes("jabatan_pejabat_terdahulu")) {
    return `Jabatan pejabat/admin LAMA (bagian "Semula"), tanpa mengulang nama dinas & kabupaten/kota jika sudah ada kolom terpisah (misal: "Kepala Dinas" atau "Kepala Bidang PIAK"). Wajib "" jika tidak disebutkan.`;
  }
  if (k.includes("nama_pejabat_terbaru")) {
    return `Nama lengkap pejabat/admin/user BARU (bagian "Menjadi" / yang diajukan/ditunjuk). Jika gelar lengkap tercantum pada halaman tanda tangan atau lampiran (misal "Romi Hendrawan, S.Sos., M.Si"), gunakan versi lengkap dengan gelar yang rapi. Wajib "" jika tidak disebutkan.`;
  }
  if (k.includes("jabatan_pejabat_terbaru")) {
    return `Jabatan pejabat/admin BARU (bagian "Menjadi"), tanpa mengulang nama dinas & kabupaten/kota jika sudah ada kolom terpisah (misal: "Kepala Dinas" atau "Kepala Bidang PIAK"). Wajib "" jika tidak disebutkan.`;
  }
  if (k === "nik" || k.includes("nik_")) {
    return `NIK (16 digit angka saja, gabungkan jika terpotong baris di tabel) khusus milik pejabat/user BARU (bagian "Menjadi" / Lampiran Daftar Pengguna), BUKAN milik pejabat lama ("Semula"). Wajib "" jika tidak ada.`;
  }
  if (k === "nip" || k.includes("nip_")) {
    return `NIP (18 digit angka saja, gabungkan jika terpotong baris di tabel) khusus milik pejabat/user BARU (bagian "Menjadi" / tanda tangan / Lampiran Daftar Pengguna), BUKAN milik pejabat lama ("Semula"). Wajib "" jika tidak ada.`;
  }
  if (
    k.includes("no_hp") ||
    k.includes("telepon") ||
    k.includes("telp") ||
    k.includes("wa")
  ) {
    return `Nomor HP / WhatsApp / telepon aktif pejabat baru atau PIC saja (tanpa kata "/HP", "HP:", atau nama orang, contoh: "081363431708"). Wajib "" jika tidak ditemukan.`;
  }
  if (k.includes("email")) {
    return `Alamat email resmi pejabat/instansi yang tercantum di kop surat atau lampiran, gabungkan tanpa spasi/baris baru jika terpotong di tabel (contoh: "disdukcapil@solokkab.go.id"). Wajib "" jika tidak ditemukan.`;
  }
  if (k.includes("alamat")) {
    return `Alamat lengkap kantor instansi pengirim dari kop surat atau lampiran dalam satu baris rapi. Wajib "" jika tidak ditemukan.`;
  }

  return `Nilai untuk kolom "${field.label}" (variabel {{${field.key}}}) jika tertulis secara eksplisit di dokumen.${capsNote} Wajib "" jika tidak ditemukan.`;
}

function sanitizeExtractedValue(
  raw: unknown,
  field: ExtractFieldSpec
): string {
  if (typeof raw !== "string") return "";
  const lowerKey = field.key.toLowerCase();
  const collapseNewlines =
    field.type !== "textarea" || lowerKey.includes("alamat");
  const trimmed = collapseNewlines
    ? raw.replace(/\r?\n+/g, " ").replace(/\s+/g, " ").trim()
    : raw.trim();
  if (EMPTY_SENTINELS.has(trimmed.toLowerCase())) {
    return "";
  }

  if (field.type === "date") {
    return normalizeDateValue(trimmed);
  }

  // Strip stray spaces/punctuation from NIK & NIP if value is numeric
  if (lowerKey === "nik" || lowerKey === "nip") {
    const digitsOnly = trimmed.replace(/[\s.\-]/g, "");
    if (/^\d+$/.test(digitsOnly)) {
      return digitsOnly;
    }
  }

  // Merge line-wrapped email addresses cleanly (e.g. "disdukcapil@solokka b.go.id")
  if (lowerKey.includes("email")) {
    const compact = trimmed.replace(/\s+/g, "");
    if (compact.includes("@")) {
      return compact;
    }
  }

  // Strip accidental label prefixes on phone numbers (e.g. "/HP 0813..." -> "0813...")
  if (
    lowerKey.includes("no_hp") ||
    lowerKey.includes("telepon") ||
    lowerKey.includes("telp") ||
    lowerKey.includes("wa")
  ) {
    const stripped = trimmed
      .replace(/^[\s\/\-:]*(?:no\.?\s*)?(?:hp|wa|telp|telepon)\.?\s*[:\-]?\s*/i, "")
      .trim();
    if (stripped) {
      return stripped;
    }
  }

  if (isAllCapsVariableKey(field.key)) {
    return trimmed.toUpperCase();
  }

  return trimmed;
}

export class GeminiApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "GeminiApiError";
    this.status = status;
  }
}

export async function extractFieldsWithGemini(params: {
  apiKey: string;
  model: GeminiModelId;
  fields: ExtractFieldSpec[];
  documentParts: GeminiInputPart[];
  processedFiles: string[];
  contextLabel?: string;
}): Promise<ExtractSuratResponse> {
  const { apiKey, model, fields, documentParts, processedFiles, contextLabel } =
    params;

  // Build safe schema property names mapping back to original field keys
  const schemaProperties: Record<string, { type: string; description: string }> =
    {};
  const requiredKeys: string[] = [];
  const aliasToField = new Map<string, ExtractFieldSpec>();

  const allFieldKeysLower = new Set(fields.map((f) => f.key.toLowerCase()));

  fields.forEach((field, idx) => {
    const isSafeName = /^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(field.key);
    const alias =
      isSafeName && !aliasToField.has(field.key)
        ? field.key
        : `field_${idx}`;
    aliasToField.set(alias, field);
    schemaProperties[alias] = {
      type: "STRING",
      description: buildFieldSchemaHint(field, allFieldKeysLower),
    };
    requiredKeys.push(alias);
  });

  const systemInstruction = [
    "Anda adalah asisten ekstraksi data surat resmi pemerintahan Indonesia (termasuk surat masuk dari Dinas Dukcapil Kabupaten/Kota beserta lampirannya).",
    "Tugas Anda adalah membaca SELURUH halaman dokumen surat masuk yang dilampirkan (PDF multi-halaman, gambar/scan, Word, atau Excel) dan memetakan informasi yang TERTULIS SECARA EKSPLISIT ke dalam kolom variabel template yang diminta.",
    "",
    "ATURAN KETAT (WAJIB DIPATUHI):",
    "1. DILARANG KERAS mengarang, menebak, atau mengasumsikan data yang tidak ada di dokumen.",
    "2. Jika informasi untuk suatu kolom TIDAK ditemukan di dalam dokumen, WAJIB isi dengan string kosong \"\".",
    "3. Jangan pernah mengisi nilai placeholder seperti \"-\", \"N/A\", \"null\", \"Tidak ditemukan\", atau \"Kosong\". Gunakan \"\" saja.",
    "4. Periksa SELURUH halaman dokumen: kop surat, kepala surat (Nomor, Tanggal, Hal/Perihal), isi surat, halaman tanda tangan (nama lengkap + gelar + NIP), dan halaman lampiran tabel daftar pengguna (NIK, NIP, No HP, Email, Alamat Kantor).",
    "5. Untuk kolom tanggal, ubah ke format YYYY-MM-DD (misal 'Solok, 30 September 2026' -> '2026-09-30'). Jika tanggal tidak tertulis, isi \"\".",
    "6. Pembedaan 'Semula' vs 'Menjadi': bagian 'Semula' adalah pejabat TERDAHULU, bagian 'Menjadi' adalah pejabat TERBARU. Kolom nik, nip, no_hp, dan email WAJIB diambil dari pejabat TERBARU ('Menjadi') / lampiran daftar pengguna, BUKAN pejabat lama.",
    "7. Gabungkan teks yang terpotong ganti baris di dalam sel tabel PDF (seperti angka NIK 16 digit, NIP 18 digit, alamat email, atau perihal surat).",
    "8. Jika kolom 'nama_instansi' dan 'Kab_Kota' diminta bersamaan, pisahkan keduanya secara bersih: 'nama_instansi' hanya nama dinas/instansi (misal 'Dinas Kependudukan dan Pencatatan Sipil') tanpa mengulang nama Kabupaten/Kota, dan 'Kab_Kota' berisi 'Kabupaten ...' atau 'Kota ...'.",
    "9. Jika sebuah variabel ditulis dalam HURUF KAPITAL SEMUA (contoh: NAMA_INSTANSI, KAB_KOTA), kembalikan nilainya dalam HURUF KAPITAL SEMUA.",
  ].join("\n");

  const fieldListPrompt = fields
    .map(
      (f) =>
        `- ${f.key} (Label: ${f.label}, Tipe: ${f.type})`
    )
    .join("\n");

  const userPrompt = [
    contextLabel
      ? `Target template/grup: ${contextLabel}.`
      : "Target: pengisian variabel template surat.",
    `File surat masuk yang diunggah: ${processedFiles.join(", ")}.`,
    "",
    "Ekstrak nilai dari dokumen di atas untuk setiap variabel berikut (isi \"\" jika data terkait tidak ditemukan di dokumen):",
    fieldListPrompt,
  ].join("\n");

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const requestBody = {
    systemInstruction: {
      parts: [{ text: systemInstruction }],
    },
    contents: [
      {
        role: "user",
        parts: [...documentParts, { text: userPrompt }],
      },
    ],
    generationConfig: {
      temperature: 0,
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          extracted: {
            type: "OBJECT",
            properties: schemaProperties,
            required: requiredKeys,
          },
          summary: {
            type: "STRING",
            description:
              "Ringkasan 1 kalimat singkat dalam Bahasa Indonesia mengenai surat masuk yang dibaca (jenis surat & instansi daerah asal).",
          },
        },
        required: ["extracted", "summary"],
      },
    },
  };

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(90_000),
    });
  } catch (err) {
    if (err instanceof Error && err.name === "TimeoutError") {
      throw new GeminiApiError(
        "Waktu tunggu ke API Gemini habis. Coba lagi atau gunakan ukuran file yang lebih kecil.",
        504
      );
    }
    throw new GeminiApiError(
      "Tidak dapat terhubung ke server API Gemini. Pastikan koneksi internet aktif.",
      502
    );
  }

  const rawJson = (await response.json().catch(() => null)) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      finishReason?: string;
    }>;
    error?: { code?: number; message?: string; status?: string };
  } | null;

  if (!response.ok) {
    const apiMsg = rawJson?.error?.message ?? "";
    const apiStatus = rawJson?.error?.status ?? "";

    if (
      response.status === 400 &&
      (apiMsg.toLowerCase().includes("api key") ||
        apiStatus === "INVALID_ARGUMENT")
    ) {
      throw new GeminiApiError(
        apiMsg.toLowerCase().includes("api key")
          ? "API Key Gemini tidak valid. Periksa kembali API Key Anda di Google AI Studio."
          : `Permintaan ditolak oleh Gemini: ${apiMsg || "Format input tidak didukung."}`,
        400
      );
    }
    if (response.status === 401 || response.status === 403) {
      throw new GeminiApiError(
        "API Key Gemini ditolak atau tidak memiliki izin akses untuk model ini.",
        response.status
      );
    }
    if (response.status === 404) {
      throw new GeminiApiError(
        `Model "${model}" tidak ditemukan atau belum aktif pada API Key ini. Coba pilih Gemini 4 Hydrogen / Gemini 3.8 Flash atau klik Segarkan daftar model.`,
        404
      );
    }
    if (response.status === 429) {
      throw new GeminiApiError(
        "Kuota API Gemini sedang penuh (rate limit). Tunggu sebentar atau ganti model ke Gemini 3.5 Flash-Lite / Gemini 4 Hydrogen.",
        429
      );
    }

    throw new GeminiApiError(
      apiMsg
        ? `Gagal memanggil Gemini API: ${apiMsg}`
        : `Gemini API mengembalikan error HTTP ${response.status}.`,
      response.status >= 400 && response.status < 600 ? response.status : 502
    );
  }

  const candidateText =
    rawJson?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? "")
      .join("")
      .trim() ?? "";

  if (!candidateText) {
    const finishReason = rawJson?.candidates?.[0]?.finishReason;
    throw new GeminiApiError(
      finishReason
        ? `Gemini tidak menghasilkan data ekstraksi (${finishReason}). Coba unggah dokumen yang lebih jelas.`
        : "Gemini tidak mengembalikan respons teks yang valid.",
      502
    );
  }

  let parsedPayload: {
    extracted?: Record<string, unknown>;
    summary?: unknown;
  };
  try {
    const cleanJsonText = candidateText
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    parsedPayload = JSON.parse(cleanJsonText) as {
      extracted?: Record<string, unknown>;
      summary?: unknown;
    };
  } catch {
    throw new GeminiApiError(
      "Respons JSON dari Gemini tidak dapat dibaca. Silakan coba ekstrak ulang.",
      502
    );
  }

  const rawExtracted = parsedPayload.extracted ?? {};
  const values: Record<string, string> = {};
  const foundKeys: string[] = [];
  const missingKeys: string[] = [];

  for (const [alias, field] of aliasToField.entries()) {
    const cleaned = sanitizeExtractedValue(
      rawExtracted[alias] ?? rawExtracted[field.key],
      field
    );
    values[field.key] = cleaned;
    if (cleaned.length > 0) {
      foundKeys.push(field.key);
    } else {
      missingKeys.push(field.key);
    }
  }

  const summary =
    typeof parsedPayload.summary === "string" && parsedPayload.summary.trim()
      ? parsedPayload.summary.trim()
      : `Berhasil memindai ${processedFiles.length} file surat masuk.`;

  return {
    values,
    foundKeys,
    missingKeys,
    summary,
    model,
    processedFiles,
  };
}
