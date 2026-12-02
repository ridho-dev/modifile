"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import {
  DEFAULT_GROUP_PERGANTIAN_USER,
  ensureDefaultTemplatesSeeded,
  seedMissingPergantianUserDocs,
  templateRepository,
} from "@/lib/storage";
import { parseTemplateFile } from "@/lib/templates/file-processor";
import type {
  ActivityLog,
  DashboardStats,
  TemplateRecord,
  TemplateSummary,
} from "@/types/template";

interface UploadModalOptions {
  defaultGroupId?: string;
  onSuccess?: (template: TemplateRecord) => void;
}

interface TemplatesContextValue {
  templates: TemplateSummary[];
  stats: DashboardStats;
  activities: ActivityLog[];
  isLoading: boolean;
  isUploadModalOpen: boolean;
  uploadDefaultGroupId: string;
  openUploadModal: (options?: UploadModalOptions) => void;
  closeUploadModal: () => void;
  refreshAll: () => Promise<void>;
  getTemplateById: (id: string) => Promise<TemplateRecord | null>;
  uploadTemplate: (params: {
    name: string;
    file: File;
    groupId?: string;
  }) => Promise<TemplateRecord>;
  updateTemplate: (params: {
    id: string;
    name: string;
    file?: File | null;
  }) => Promise<TemplateRecord>;
  deleteTemplate: (id: string, name?: string) => Promise<void>;
  recordExport: (params: {
    templateId: string;
    templateName: string;
    format: "docx" | "xlsx" | "pdf";
    fileName: string;
  }) => Promise<void>;
  restoreDefaultGroup: () => Promise<TemplateRecord[]>;
}

const TemplatesContext = createContext<TemplatesContextValue | null>(null);

const INITIAL_STATS: DashboardStats = {
  totalTemplates: 0,
  totalGeneratedLetters: 0,
  lastActivity: null,
};

export function TemplatesProvider({ children }: { children: React.ReactNode }) {
  const [templates, setTemplates] = useState<TemplateSummary[]>([]);
  const [stats, setStats] = useState<DashboardStats>(INITIAL_STATS);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadDefaultGroupId, setUploadDefaultGroupId] = useState<string>("");

  const uploadSuccessCallbackRef = useRef<
    ((template: TemplateRecord) => void) | null
  >(null);

  const refreshAll = useCallback(async () => {
    const [list, dashboardStats, recentActivities] = await Promise.all([
      templateRepository.listTemplates(),
      templateRepository.getDashboardStats(),
      templateRepository.listActivities(8),
    ]);
    setTemplates(list);
    setStats(dashboardStats);
    setActivities(recentActivities);
  }, []);

  useEffect(() => {
    let active = true;

    async function init() {
      try {
        setIsLoading(true);
        await ensureDefaultTemplatesSeeded();
        if (!active) return;
        await refreshAll();
      } catch (err) {
        console.error("Gagal memuat penyimpanan template:", err);
        if (active) {
          toast.error("Gagal memuat data template lokal.");
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }

    init();
    return () => {
      active = false;
    };
  }, [refreshAll]);

  const openUploadModal = useCallback((options?: UploadModalOptions) => {
    uploadSuccessCallbackRef.current = options?.onSuccess ?? null;
    setUploadDefaultGroupId(options?.defaultGroupId ?? "");
    setIsUploadModalOpen(true);
  }, []);

  const closeUploadModal = useCallback(() => {
    setIsUploadModalOpen(false);
    setUploadDefaultGroupId("");
    uploadSuccessCallbackRef.current = null;
  }, []);

  const getTemplateById = useCallback((id: string) => {
    return templateRepository.getTemplateById(id);
  }, []);

  const uploadTemplate = useCallback(
    async ({
      name,
      file,
      groupId,
    }: {
      name: string;
      file: File;
      groupId?: string;
    }) => {
      const trimmedName = name.trim();
      if (!trimmedName) {
        throw new Error("Nama template wajib diisi sebelum disimpan.");
      }

      const arrayBuffer = await file.arrayBuffer();
      const parsed = parseTemplateFile(file.name, arrayBuffer);

      const resolvedGroupId = groupId?.trim() || undefined;
      const resolvedGroupName =
        resolvedGroupId === DEFAULT_GROUP_PERGANTIAN_USER.id
          ? DEFAULT_GROUP_PERGANTIAN_USER.name
          : undefined;

      const created = await templateRepository.createTemplate({
        name: trimmedName,
        originalFileName: file.name,
        fileType: parsed.fileType,
        fileSize: file.size,
        fileData: arrayBuffer,
        fields: parsed.fields,
        paperSize: parsed.paperSize,
        groupId: resolvedGroupId,
        groupName: resolvedGroupName,
        isSample: false,
      });

      await refreshAll();

      const callback = uploadSuccessCallbackRef.current;
      uploadSuccessCallbackRef.current = null;
      setIsUploadModalOpen(false);
      setUploadDefaultGroupId("");

      toast.success(`Template "${created.name}" berhasil disimpan`, {
        description:
          created.fields.length > 0
            ? `${created.fields.length} variabel {{...}} terdeteksi otomatis.`
            : "Dokumen disimpan (belum ada tag {{variabel}} terdeteksi).",
      });

      if (callback) {
        callback(created);
      }

      return created;
    },
    [refreshAll]
  );

  const updateTemplate = useCallback(
    async ({
      id,
      name,
      file,
    }: {
      id: string;
      name: string;
      file?: File | null;
    }) => {
      const trimmedName = name.trim();
      if (!trimmedName) {
        throw new Error("Nama template wajib diisi.");
      }

      let updated: TemplateRecord;

      if (file) {
        const arrayBuffer = await file.arrayBuffer();
        const parsed = parseTemplateFile(file.name, arrayBuffer);

        updated = await templateRepository.updateTemplate(id, {
          name: trimmedName,
          originalFileName: file.name,
          fileType: parsed.fileType,
          fileSize: file.size,
          fileData: arrayBuffer,
          fields: parsed.fields,
          paperSize: parsed.paperSize,
        });
      } else {
        updated = await templateRepository.updateTemplate(id, {
          name: trimmedName,
        });
      }

      await refreshAll();

      toast.success(`Template "${updated.name}" berhasil diperbarui`, {
        description: file
          ? `File ${updated.fileType.toUpperCase()} baru disimpan dengan ${updated.fields.length} variabel terdeteksi.`
          : "Perubahan nama template telah disimpan.",
      });

      return updated;
    },
    [refreshAll]
  );

  const deleteTemplate = useCallback(
    async (id: string, name?: string) => {
      await templateRepository.deleteTemplate(id);
      await refreshAll();
      toast.success(
        name ? `Template "${name}" berhasil dihapus` : "Template berhasil dihapus"
      );
    },
    [refreshAll]
  );

  const recordExport = useCallback(
    async (params: {
      templateId: string;
      templateName: string;
      format: "docx" | "xlsx" | "pdf";
      fileName: string;
    }) => {
      await templateRepository.recordDocumentExport(params);
      await refreshAll();
    },
    [refreshAll]
  );

  const restoreDefaultGroup = useCallback(async () => {
    const created = await seedMissingPergantianUserDocs();
    await refreshAll();
    if (created.length > 0) {
      toast.success(
        `Grup "${DEFAULT_GROUP_PERGANTIAN_USER.name}" berhasil dipulihkan`,
        {
          description: `${created.length} dokumen default telah ditambahkan kembali.`,
        }
      );
    } else {
      toast.info(
        `Seluruh dokumen default grup "${DEFAULT_GROUP_PERGANTIAN_USER.name}" sudah tersedia.`
      );
    }
    return created;
  }, [refreshAll]);

  const value = useMemo<TemplatesContextValue>(
    () => ({
      templates,
      stats,
      activities,
      isLoading,
      isUploadModalOpen,
      uploadDefaultGroupId,
      openUploadModal,
      closeUploadModal,
      refreshAll,
      getTemplateById,
      uploadTemplate,
      updateTemplate,
      deleteTemplate,
      recordExport,
      restoreDefaultGroup,
    }),
    [
      templates,
      stats,
      activities,
      isLoading,
      isUploadModalOpen,
      uploadDefaultGroupId,
      openUploadModal,
      closeUploadModal,
      refreshAll,
      getTemplateById,
      uploadTemplate,
      updateTemplate,
      deleteTemplate,
      recordExport,
      restoreDefaultGroup,
    ]
  );

  return (
    <TemplatesContext.Provider value={value}>
      {children}
    </TemplatesContext.Provider>
  );
}

export function useTemplates(): TemplatesContextValue {
  const ctx = useContext(TemplatesContext);
  if (!ctx) {
    throw new Error("useTemplates harus digunakan di dalam TemplatesProvider.");
  }
  return ctx;
}
