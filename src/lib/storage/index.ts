import { parseDocxTemplate } from "@/lib/docx/parser";
import { parseXlsxTemplate } from "@/lib/xlsx/parser";
import type { TemplateFileType, TemplateRecord } from "@/types/template";
import { IndexedDBTemplateRepository } from "./indexeddb-repository";
import type { TemplateRepository } from "./repository";

/**
 * Active storage repository singleton.
 * Swap `IndexedDBTemplateRepository` with a Supabase/PostgreSQL repository class
 * implementing `TemplateRepository` when migrating to a cloud backend.
 */
export const templateRepository: TemplateRepository =
  new IndexedDBTemplateRepository();

export const DEFAULT_GROUP_PERGANTIAN_USER = {
  id: "pergantian-user",
  name: "Pergantian User",
  description:
    "Paket default 3 dokumen resmi untuk proses pergantian User ID Administrator DWH Terpusat.",
} as const;

const SEED_FLAG_PERGANTIAN_USER = "pergantian_user_group_v1";
const SEED_FLAG_REAL_DEFAULTS_V2 = "pergantian_user_real_defaults_v2";

interface DefaultTemplateAsset {
  defaultKey: string;
  name: string;
  originalFileName: string;
  fileType: TemplateFileType;
  groupOrder: number;
  assetUrl: string;
}

const PERGANTIAN_USER_DEFAULTS: DefaultTemplateAsset[] = [
  {
    defaultKey: "pergantian-user:dokumen",
    name: "Dokumen Pergantian User",
    originalFileName: "Penyampaian_Penggantian_User_ID_Administrator.docx",
    fileType: "docx",
    groupOrder: 1,
    assetUrl: "/templates/pergantian-user/dokumen-pergantian-user.docx",
  },
  {
    defaultKey: "pergantian-user:form-user",
    name: "Form User",
    originalFileName: "Template_FORM_USER_ID.xlsx",
    fileType: "xlsx",
    groupOrder: 2,
    assetUrl: "/templates/pergantian-user/form-user.xlsx",
  },
  {
    defaultKey: "pergantian-user:bast",
    name: "BAST",
    originalFileName: "Template_BAST_Pergantian_User.docx",
    fileType: "docx",
    groupOrder: 3,
    assetUrl: "/templates/pergantian-user/bast.docx",
  },
];

async function loadBundledTemplate(asset: DefaultTemplateAsset): Promise<{
  fileData: ArrayBuffer;
  fields: string[];
  paperSize: ReturnType<typeof parseDocxTemplate>["paperSize"];
}> {
  const response = await fetch(asset.assetUrl, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Gagal memuat file default ${asset.name}.`);
  }
  const fileData = await response.arrayBuffer();
  const parsed =
    asset.fileType === "xlsx"
      ? parseXlsxTemplate(fileData)
      : parseDocxTemplate(fileData);

  return {
    fileData,
    fields: parsed.fields,
    paperSize: parsed.paperSize,
  };
}

/**
 * Seeds any missing default documents inside the built-in "Pergantian User" group:
 * 1. Dokumen Pergantian User (.docx — 9 variabel)
 * 2. Form User (.xlsx — 8 variabel pada sheet List User)
 * 3. BAST (.docx — 8 variabel Berita Acara Serah Terima User ID)
 */
export async function seedMissingPergantianUserDocs(): Promise<TemplateRecord[]> {
  const existing = await templateRepository.listTemplates();
  const existingDefaultKeys = new Set(
    existing.map((t) => t.defaultKey).filter(Boolean)
  );

  const created: TemplateRecord[] = [];

  for (const asset of PERGANTIAN_USER_DEFAULTS) {
    if (existingDefaultKeys.has(asset.defaultKey)) continue;

    const { fileData, fields, paperSize } = await loadBundledTemplate(asset);
    created.push(
      await templateRepository.createTemplate({
        name: asset.name,
        originalFileName: asset.originalFileName,
        fileType: asset.fileType,
        fileSize: fileData.byteLength,
        fileData,
        fields,
        paperSize,
        groupId: DEFAULT_GROUP_PERGANTIAN_USER.id,
        groupName: DEFAULT_GROUP_PERGANTIAN_USER.name,
        groupOrder: asset.groupOrder,
        defaultKey: asset.defaultKey,
        isPlaceholder: false,
        isSample: false,
      })
    );
  }

  return created;
}

/**
 * Automatically upgrades any older starter placeholder records (`isPlaceholder: true`)
 * for Form User and BAST in existing browser sessions to the bundled official templates,
 * without touching user-uploaded or manually replaced templates.
 */
async function upgradePlaceholderPergantianUserDocs(): Promise<void> {
  const existing = await templateRepository.listTemplates();
  const assetByKey = new Map(
    PERGANTIAN_USER_DEFAULTS.map((asset) => [asset.defaultKey, asset])
  );

  for (const tpl of existing) {
    if (!tpl.defaultKey || !tpl.isPlaceholder) continue;
    const asset = assetByKey.get(tpl.defaultKey);
    if (!asset) continue;

    const { fileData, fields, paperSize } = await loadBundledTemplate(asset);
    await templateRepository.updateTemplate(tpl.id, {
      name: tpl.name,
      originalFileName: asset.originalFileName,
      fileType: asset.fileType,
      fileSize: fileData.byteLength,
      fileData,
      fields,
      paperSize,
    });
  }
}

let ensureSeedPromise: Promise<void> | null = null;

/**
 * Ensures the default "Pergantian User" group (3 real documents) is seeded once on startup
 * and upgrades any older starter placeholders to the official templates automatically.
 */
export function ensureDefaultTemplatesSeeded(): Promise<void> {
  if (!ensureSeedPromise) {
    ensureSeedPromise = (async () => {
      const alreadySeededV1 = await templateRepository.hasSeededFlag(
        SEED_FLAG_PERGANTIAN_USER
      );

      if (!alreadySeededV1) {
        await seedMissingPergantianUserDocs();
        await templateRepository.markSeededFlag(SEED_FLAG_PERGANTIAN_USER);
        await templateRepository.markSeededFlag(SEED_FLAG_REAL_DEFAULTS_V2);
        return;
      }

      const alreadyUpgradedV2 = await templateRepository.hasSeededFlag(
        SEED_FLAG_REAL_DEFAULTS_V2
      );
      if (!alreadyUpgradedV2) {
        await upgradePlaceholderPergantianUserDocs();
        await templateRepository.markSeededFlag(SEED_FLAG_REAL_DEFAULTS_V2);
      }
    })().catch((err) => {
      ensureSeedPromise = null;
      throw err;
    });
  }

  return ensureSeedPromise;
}
