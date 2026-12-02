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
import { parseDocxTemplate } from "@/lib/docx/parser";
import {
  createSampleTemplateRecord,
  ensureSampleTemplateSeeded,
  templateRepository,
} from "@/lib/storage";
import type {
  ActivityLog,
  DashboardStats,
  TemplateRecord,
  TemplateSummary,
} from "@/types/template";

interface UploadModalOptions {
  onSuccess?: (template: TemplateRecord) => void;
}

interface TemplatesContextValue {
  templates: TemplateSummary[];
  stats: DashboardStats;
  activities: ActivityLog[];
  isLoading: boolean;
  isUploadModalOpen: boolean;
  openUploadModal: (options?: UploadModalOptions) => void;
  closeUploadModal: () => void;
  refreshAll: () => Promise<void>;
  getTemplateById: (id: string) => Promise<TemplateRecord | null>;
  uploadTemplate: (params: {
    name: string;
    file: File;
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
    format: "docx" | "pdf";
    fileName: string;
  }) => Promise<void>;
  restoreSampleTemplate: () => Promise<TemplateRecord>;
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
        await ensureSampleTemplateSeeded();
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
    setIsUploadModalOpen(true);
  }, []);

  const closeUploadModal = useCallback(() => {
    setIsUploadModalOpen(false);
    uploadSuccessCallbackRef.current = null;
  }, []);

  const getTemplateById = useCallback((id: string) => {
    return templateRepository.getTemplateById(id);
  }, []);

  const uploadTemplate = useCallback(
    async ({ name, file }: { name: string; file: File }) => {
      const trimmedName = name.trim();
      if (!trimmedName) {
        throw new Error("Nama template wajib diisi sebelum disimpan.");
      }

      const isDocxName = file.name.toLowerCase().endsWith(".docx");
      if (!isDocxName) {
        throw new Error(
          "Format file tidak didukung. Harap unggah file Microsoft Word (.docx)."
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      const parsed = parseDocxTemplate(arrayBuffer);

      const created = await templateRepository.createTemplate({
        name: trimmedName,
        originalFileName: file.name,
        fileSize: file.size,
        fileData: arrayBuffer,
        fields: parsed.fields,
        paperSize: parsed.paperSize,
        isSample: false,
      });

      await refreshAll();

      const callback = uploadSuccessCallbackRef.current;
      uploadSuccessCallbackRef.current = null;
      setIsUploadModalOpen(false);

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
        const isDocxName = file.name.toLowerCase().endsWith(".docx");
        if (!isDocxName) {
          throw new Error(
            "Format file tidak didukung. Harap unggah file Microsoft Word (.docx)."
          );
        }

        const arrayBuffer = await file.arrayBuffer();
        const parsed = parseDocxTemplate(arrayBuffer);

        updated = await templateRepository.updateTemplate(id, {
          name: trimmedName,
          originalFileName: file.name,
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
          ? `File baru disimpan dengan ${updated.fields.length} variabel terdeteksi.`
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
      format: "docx" | "pdf";
      fileName: string;
    }) => {
      await templateRepository.recordDocumentExport(params);
      await refreshAll();
    },
    [refreshAll]
  );

  const restoreSampleTemplate = useCallback(async () => {
    const record = await createSampleTemplateRecord();
    await refreshAll();
    toast.success(`Template contoh "${record.name}" berhasil ditambahkan`, {
      description: `${record.fields.length} variabel siap diuji di Studio Surat.`,
    });
    return record;
  }, [refreshAll]);

  const value = useMemo<TemplatesContextValue>(
    () => ({
      templates,
      stats,
      activities,
      isLoading,
      isUploadModalOpen,
      openUploadModal,
      closeUploadModal,
      refreshAll,
      getTemplateById,
      uploadTemplate,
      updateTemplate,
      deleteTemplate,
      recordExport,
      restoreSampleTemplate,
    }),
    [
      templates,
      stats,
      activities,
      isLoading,
      isUploadModalOpen,
      openUploadModal,
      closeUploadModal,
      refreshAll,
      getTemplateById,
      uploadTemplate,
      updateTemplate,
      deleteTemplate,
      recordExport,
      restoreSampleTemplate,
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
