import { parseDocxTemplate } from "@/lib/docx/parser";
import {
  generateSampleDocxArrayBuffer,
  SAMPLE_TEMPLATE_FILENAME,
  SAMPLE_TEMPLATE_NAME,
} from "@/lib/docx/sample-template";
import type { TemplateRecord } from "@/types/template";
import { IndexedDBTemplateRepository } from "./indexeddb-repository";
import type { TemplateRepository } from "./repository";

/**
 * Active storage repository singleton.
 * Swap `IndexedDBTemplateRepository` with a Supabase/PostgreSQL repository class
 * implementing `TemplateRepository` when migrating to a cloud backend.
 */
export const templateRepository: TemplateRepository =
  new IndexedDBTemplateRepository();

/**
 * Seeds a built-in valid Indonesian formal letter (.docx) template on first launch
 * so users can immediately test Modifile without needing an external Word file.
 */
export async function ensureSampleTemplateSeeded(): Promise<TemplateRecord | null> {
  const alreadySeeded = await templateRepository.hasSeededSample();
  if (alreadySeeded) return null;

  const existing = await templateRepository.listTemplates();
  if (existing.length > 0) {
    await templateRepository.markSampleSeeded();
    return null;
  }

  const record = await createSampleTemplateRecord();
  await templateRepository.markSampleSeeded();
  return record;
}

/**
 * Creates a fresh built-in sample template record (also callable if user wants to restore the sample).
 */
export async function createSampleTemplateRecord(): Promise<TemplateRecord> {
  const fileData = generateSampleDocxArrayBuffer();
  const parsed = parseDocxTemplate(fileData);

  return templateRepository.createTemplate({
    name: SAMPLE_TEMPLATE_NAME,
    originalFileName: SAMPLE_TEMPLATE_FILENAME,
    fileSize: fileData.byteLength,
    fileData,
    fields: parsed.fields,
    paperSize: parsed.paperSize,
    isSample: true,
  });
}
