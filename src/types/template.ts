export type FieldInputType = "text" | "date" | "textarea";

export type TemplateFileType = "docx" | "xlsx";

export interface FieldDescriptor {
  key: string;
  label: string;
  type: FieldInputType;
  placeholder: string;
}

export interface PaperDimensions {
  widthMm: number;
  heightMm: number;
  orientation: "portrait" | "landscape";
  label: string;
}

export interface TemplateRecord {
  id: string;
  name: string;
  originalFileName: string;
  fileType: TemplateFileType;
  fileSize: number;
  fileData: ArrayBuffer;
  fields: string[];
  paperSize: PaperDimensions;
  groupId?: string;
  groupName?: string;
  groupOrder?: number;
  defaultKey?: string;
  isPlaceholder?: boolean;
  createdAt: string;
  updatedAt: string;
  lastUsedAt?: string;
  usageCount: number;
  isSample?: boolean;
}

export type TemplateSummary = Omit<TemplateRecord, "fileData">;

export type ActivityType =
  | "upload"
  | "update"
  | "use"
  | "export_docx"
  | "export_xlsx"
  | "export_pdf"
  | "delete";

export interface ActivityLog {
  id: string;
  type: ActivityType;
  templateId?: string;
  templateName: string;
  timestamp: string;
  details: string;
}

export interface DashboardStats {
  totalTemplates: number;
  totalGeneratedLetters: number;
  lastActivity: ActivityLog | null;
}

export interface CreateTemplateInput {
  name: string;
  originalFileName: string;
  fileType: TemplateFileType;
  fileSize: number;
  fileData: ArrayBuffer;
  fields: string[];
  paperSize: PaperDimensions;
  groupId?: string;
  groupName?: string;
  groupOrder?: number;
  defaultKey?: string;
  isPlaceholder?: boolean;
  isSample?: boolean;
}

export interface UpdateTemplateInput {
  name: string;
  originalFileName?: string;
  fileType?: TemplateFileType;
  fileSize?: number;
  fileData?: ArrayBuffer;
  fields?: string[];
  paperSize?: PaperDimensions;
  groupId?: string;
  groupName?: string;
}
