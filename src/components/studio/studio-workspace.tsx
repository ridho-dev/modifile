"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FileText, Loader2, Plus, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { UpdateTemplateModal } from "@/components/templates/update-template-modal";
import { Button } from "@/components/ui/button";
import { useTemplates } from "@/context/templates-context";
import {
  downloadFilledDocx,
  renderFilledDocxBuffer,
} from "@/lib/docx/generator";
import { buildFieldDescriptors, generateDummyData } from "@/lib/docx/parser";
import { downloadFilledPdf } from "@/lib/docx/pdf-export";
import type { TemplateRecord } from "@/types/template";
import { DynamicFormPanel } from "./dynamic-form-panel";
import { StudioHeader } from "./studio-header";

export function StudioWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlTemplateId = searchParams.get("template");

  const {
    templates,
    isLoading: isTemplatesLoading,
    getTemplateById,
    openUploadModal,
    recordExport,
    restoreSampleTemplate,
  } = useTemplates();

  const [selectedId, setSelectedId] = useState<string | null>(urlTemplateId);
  const [activeTemplate, setActiveTemplate] = useState<TemplateRecord | null>(
    null
  );
  const [isLoadingRecord, setIsLoadingRecord] = useState(false);

  // Preserve per-template draft form values & output filenames within the active session
  const [draftsByTemplate, setDraftsByTemplate] = useState<
    Record<string, Record<string, string>>
  >({});
  const [outputNameByTemplate, setOutputNameByTemplate] = useState<
    Record<string, string>
  >({});

  const [isExportingDocx, setIsExportingDocx] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);

  // Sync selected template ID with URL parameter or first available template
  useEffect(() => {
    if (isTemplatesLoading) return;

    if (templates.length === 0) {
      setSelectedId(null);
      setActiveTemplate(null);
      return;
    }

    if (urlTemplateId && templates.some((t) => t.id === urlTemplateId)) {
      setSelectedId(urlTemplateId);
      return;
    }

    if (!selectedId || !templates.some((t) => t.id === selectedId)) {
      setSelectedId(templates[0].id);
    }
  }, [urlTemplateId, templates, isTemplatesLoading, selectedId]);

  // Fetch full binary TemplateRecord from IndexedDB whenever selectedId changes
  useEffect(() => {
    if (!selectedId) {
      setActiveTemplate(null);
      return;
    }

    let active = true;
    setIsLoadingRecord(true);

    getTemplateById(selectedId)
      .then((record) => {
        if (!active) return;
        setActiveTemplate(record);
      })
      .catch((err) => {
        console.error("Gagal memuat template:", err);
        if (active) {
          toast.error("Gagal memuat file template dari penyimpanan lokal.");
        }
      })
      .finally(() => {
        if (active) setIsLoadingRecord(false);
      });

    return () => {
      active = false;
    };
  }, [selectedId, getTemplateById]);

  const fieldDescriptors = useMemo(() => {
    if (!activeTemplate) return [];
    return buildFieldDescriptors(activeTemplate.fields);
  }, [activeTemplate]);

  const currentValues = useMemo(() => {
    if (!activeTemplate) return {};
    return draftsByTemplate[activeTemplate.id] ?? {};
  }, [activeTemplate, draftsByTemplate]);

  const currentOutputName = activeTemplate
    ? (outputNameByTemplate[activeTemplate.id] ?? activeTemplate.name)
    : "";

  const handleSelectTemplate = (templateId: string) => {
    setSelectedId(templateId);
    router.replace(`/studio?template=${templateId}`);
  };

  const handleUploadNew = () => {
    openUploadModal({
      onSuccess: (created) => {
        setSelectedId(created.id);
        router.replace(`/studio?template=${created.id}`);
      },
    });
  };

  const handleChangeValue = (key: string, value: string) => {
    if (!activeTemplate) return;
    setDraftsByTemplate((prev) => ({
      ...prev,
      [activeTemplate.id]: {
        ...(prev[activeTemplate.id] ?? {}),
        [key]: value,
      },
    }));
  };

  const handleChangeOutputName = (name: string) => {
    if (!activeTemplate) return;
    setOutputNameByTemplate((prev) => ({
      ...prev,
      [activeTemplate.id]: name,
    }));
  };

  const handleFillDummy = () => {
    if (!activeTemplate) return;
    const dummy = generateDummyData(fieldDescriptors);
    setDraftsByTemplate((prev) => ({
      ...prev,
      [activeTemplate.id]: dummy,
    }));
    toast.success("Data dummy berhasil diisikan", {
      description: "Siap diunduh sebagai file Word (.docx) atau PDF (.pdf).",
    });
  };

  const handleResetForm = () => {
    if (!activeTemplate) return;
    setDraftsByTemplate((prev) => ({
      ...prev,
      [activeTemplate.id]: {},
    }));
    toast.info("Form input telah dikosongkan");
  };

  const handleTemplateUpdated = (updated: TemplateRecord) => {
    const previousName = activeTemplate?.name;
    setActiveTemplate(updated);
    setOutputNameByTemplate((prev) => {
      const currentCustom = prev[updated.id];
      if (!currentCustom || currentCustom === previousName) {
        return { ...prev, [updated.id]: updated.name };
      }
      return prev;
    });
  };

  const handleExportDocx = async () => {
    if (!activeTemplate) return;
    setIsExportingDocx(true);
    try {
      const fileName = await downloadFilledDocx({
        templateBuffer: activeTemplate.fileData,
        outputName: currentOutputName.trim() || activeTemplate.name,
        values: currentValues,
        fields: fieldDescriptors,
      });

      await recordExport({
        templateId: activeTemplate.id,
        templateName: activeTemplate.name,
        format: "docx",
        fileName,
      });

      toast.success("Dokumen Word (.docx) berhasil dibuat", {
        description: `File "${fileName}" telah diunduh.`,
      });
    } catch (err) {
      console.error("Export DOCX failed:", err);
      toast.error("Gagal memproses dokumen Word (.docx)", {
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan pemrosesan.",
      });
    } finally {
      setIsExportingDocx(false);
    }
  };

  const handleExportPdf = async () => {
    if (!activeTemplate) return;
    setIsExportingPdf(true);
    try {
      const filledBuffer = renderFilledDocxBuffer(
        activeTemplate.fileData,
        currentValues,
        fieldDescriptors
      );

      const { fileName } = await downloadFilledPdf({
        filledDocxBuffer: filledBuffer,
        outputName: currentOutputName.trim() || activeTemplate.name,
        paperSize: activeTemplate.paperSize,
      });

      await recordExport({
        templateId: activeTemplate.id,
        templateName: activeTemplate.name,
        format: "pdf",
        fileName,
      });

      toast.success("Dokumen PDF (.pdf) berhasil dibuat", {
        description: `File "${fileName}" telah diunduh.`,
      });
    } catch (err) {
      console.error("Export PDF failed:", err);
      toast.error("Gagal mengonversi dokumen ke PDF", {
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan saat konversi PDF.",
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleRestoreSample = async () => {
    const sample = await restoreSampleTemplate();
    setSelectedId(sample.id);
    router.replace(`/studio?template=${sample.id}`);
  };

  return (
    <div className="flex min-h-full flex-col bg-slate-50">
      <StudioHeader
        templates={templates}
        selectedTemplateId={selectedId}
        onSelectTemplate={handleSelectTemplate}
        onUploadNew={handleUploadNew}
        onExportDocx={handleExportDocx}
        onExportPdf={handleExportPdf}
        isExportingDocx={isExportingDocx}
        isExportingPdf={isExportingPdf}
        hasActiveTemplate={Boolean(activeTemplate)}
      />

      {isTemplatesLoading || isLoadingRecord ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 py-20">
          <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
          <p className="text-sm font-medium text-slate-600">
            Memuat Studio Surat...
          </p>
        </div>
      ) : !activeTemplate ? (
        <div className="flex flex-1 flex-col items-center justify-center p-6 py-20 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <FileText className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            Belum Ada Template yang Dipilih
          </h2>
          <p className="mt-1 max-w-md text-sm text-slate-500">
            Unggah template Word (.docx) Anda sendiri atau muat template contoh bawaan. Aplikasi hanya akan mendeteksi dan mengganti tag{" "}
            <code className="rounded bg-indigo-50 px-1 py-0.5 font-mono text-xs text-indigo-700">
              {"{{variabel}}"}
            </code>{" "}
            tanpa mengubah layout dokumen asli.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Button onClick={handleUploadNew}>
              <Plus className="h-4 w-4" />
              Upload Template Baru
            </Button>
            <Button variant="outline" onClick={handleRestoreSample}>
              <RotateCcw className="h-4 w-4" />
              Muat Template Contoh Bawaan
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex-1">
          <DynamicFormPanel
            template={activeTemplate}
            fields={fieldDescriptors}
            values={currentValues}
            outputFileName={currentOutputName}
            onChangeOutputFileName={handleChangeOutputName}
            onChangeValue={handleChangeValue}
            onFillDummy={handleFillDummy}
            onResetForm={handleResetForm}
            onOpenUpdateModal={() => setIsUpdateModalOpen(true)}
            onExportDocx={handleExportDocx}
            onExportPdf={handleExportPdf}
            isExportingDocx={isExportingDocx}
            isExportingPdf={isExportingPdf}
          />
        </div>
      )}

      {/* Modal Perbarui Template */}
      <UpdateTemplateModal
        template={activeTemplate}
        open={isUpdateModalOpen}
        onClose={() => setIsUpdateModalOpen(false)}
        onUpdated={handleTemplateUpdated}
      />
    </div>
  );
}
