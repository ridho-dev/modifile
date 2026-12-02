import type {
  ActivityLog,
  CreateTemplateInput,
  DashboardStats,
  TemplateRecord,
  TemplateSummary,
  UpdateTemplateInput,
} from "@/types/template";

/**
 * Modular repository contract for template & activity persistence.
 * Currently backed by IndexedDB; swap the implementation in `src/lib/storage/index.ts`
 * to connect directly to Supabase, PostgreSQL, or any REST/RPC backend.
 */
export interface TemplateRepository {
  listTemplates(): Promise<TemplateSummary[]>;
  getTemplateById(id: string): Promise<TemplateRecord | null>;
  createTemplate(input: CreateTemplateInput): Promise<TemplateRecord>;
  updateTemplate(
    id: string,
    input: UpdateTemplateInput
  ): Promise<TemplateRecord>;
  deleteTemplate(id: string): Promise<void>;
  recordTemplateUsage(id: string): Promise<void>;
  recordDocumentExport(params: {
    templateId: string;
    templateName: string;
    format: "docx" | "xlsx" | "pdf";
    fileName: string;
  }): Promise<void>;
  getDashboardStats(): Promise<DashboardStats>;
  listActivities(limit?: number): Promise<ActivityLog[]>;
  hasSeededFlag(flagName: string): Promise<boolean>;
  markSeededFlag(flagName: string): Promise<void>;
}
