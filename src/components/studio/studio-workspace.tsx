"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FileText, Loader2, Plus, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { UpdateTemplateModal } from "@/components/templates/update-template-modal";
import { Button } from "@/components/ui/button";
import { useTemplates } from "@/context/templates-context";
import type { ExtractSuratResponse } from "@/lib/ai/types";
import {
  downloadFilledDocx,
  renderFilledDocxBuffer,
} from "@/lib/docx/generator";
import {
  buildFieldDescriptors,
  generateDummyData,
  isAllCapsVariableKey,
} from "@/lib/docx/parser";
import { downloadFilledPdf } from "@/lib/docx/pdf-export";
import {
  downloadFilledXlsx,
  renderFilledXlsxBuffer,
} from "@/lib/xlsx/generator";
import { getTaggedWorksheetIndices } from "@/lib/xlsx/parser";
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
    restoreDefaultGroup,
  } = useTemplates();

  const [selectedId, setSelectedId] = useState<string | null>(urlTemplateId);
  const [activeTemplate, setActiveTemplate] = useState<TemplateRecord | null>(
    null
  );
  const [isLoadingRecord, setIsLoadingRecord] = useState(false);

  // Share draft values across documents in the same group (by groupId),
  // and keep standalone templates isolated by template ID.
  const [draftsByScope, setDraftsByScope] = useState<
    Record<string, Record<string, string>>
  >({});
  const [aiFilledByScope, setAiFilledByScope] = useState<
    Record<string, string[]>
  >({});
  const [outputNameByTemplate, setOutputNameByTemplate] = useState<
    Record<string, string>
  >({});

  const [isExportingSource, setIsExportingSource] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);

  // Sync selected template ID with URL parameter or primary default document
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
      const preferred =
        templates.find((t) => t.defaultKey === "pergantian-user:dokumen") ??
        templates[0];
      setSelectedId(preferred.id);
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

  const groupSiblings = useMemo(() => {
    if (!activeTemplate?.groupId) return [];
    return templates
      .filter((t) => t.groupId === activeTemplate.groupId)
      .sort((a, b) => (a.groupOrder ?? 99) - (b.groupOrder ?? 99));
  }, [activeTemplate, templates]);

  const fieldDescriptors = useMemo(() => {
    if (!activeTemplate) return [];
    return buildFieldDescriptors(activeTemplate.fields);
  }, [activeTemplate]);

  // All unique variable keys across the active group (or single template),
  // enabling smart case-aware sync (e.g. `nama_instansi` -> `NAMA_INSTANSI` in uppercase).
  const scopeFieldKeys = useMemo(() => {
    const keys = new Set<string>();
    if (groupSiblings.length > 0) {
      for (const sibling of groupSiblings) {
        for (const k of sibling.fields) keys.add(k);
      }
    }
    if (activeTemplate) {
      for (const k of activeTemplate.fields) keys.add(k);
    }
    return Array.from(keys);
  }, [groupSiblings, activeTemplate]);

  const groupFieldDescriptors = useMemo(() => {
    return buildFieldDescriptors(scopeFieldKeys);
  }, [scopeFieldKeys]);

  const draftScopeKey = activeTemplate
    ? activeTemplate.groupId
      ? `group:${activeTemplate.groupId}`
      : `tpl:${activeTemplate.id}`
    : null;

  const currentValues = useMemo(() => {
    if (!draftScopeKey) return {};
    return draftsByScope[draftScopeKey] ?? {};
  }, [draftScopeKey, draftsByScope]);

  const currentAiFilledKeys = useMemo(() => {
    if (!draftScopeKey) return new Set<string>();
    return new Set(aiFilledByScope[draftScopeKey] ?? []);
  }, [draftScopeKey, aiFilledByScope]);

  const currentOutputName = activeTemplate
    ? (outputNameByTemplate[activeTemplate.id] ?? activeTemplate.name)
    : "";

  const handleSelectTemplate = (templateId: string) => {
    setSelectedId(templateId);
    router.replace(`/studio?template=${templateId}`);
  };

  const handleUploadNew = () => {
    openUploadModal({
      defaultGroupId: activeTemplate?.groupId,
      onSuccess: (created) => {
        setSelectedId(created.id);
        router.replace(`/studio?template=${created.id}`);
      },
    });
  };

  const propagateCaseVariants = (
    targetMap: Record<string, string>,
    sourceKey: string,
    value: string
  ) => {
    targetMap[sourceKey] = value;
    const sourceLower = sourceKey.toLowerCase();
    const sourceIsAllCaps = isAllCapsVariableKey(sourceKey);

    for (const siblingKey of scopeFieldKeys) {
      if (siblingKey === sourceKey) continue;
      if (siblingKey.toLowerCase() !== sourceLower) continue;

      const siblingIsAllCaps = isAllCapsVariableKey(siblingKey);
      if (!sourceIsAllCaps && siblingIsAllCaps) {
        // Propagate mixed/lowercase input to ALL-CAPS header tags in uppercase
        targetMap[siblingKey] = value.toUpperCase();
      } else if (!sourceIsAllCaps && !siblingIsAllCaps) {
        targetMap[siblingKey] = value;
      }
    }
  };

  const handleChangeValue = (key: string, value: string) => {
    if (!draftScopeKey) return;
    setDraftsByScope((prev) => {
      const nextScope = { ...(prev[draftScopeKey] ?? {}) };
      propagateCaseVariants(nextScope, key, value);
      return {
        ...prev,
        [draftScopeKey]: nextScope,
      };
    });
    setAiFilledByScope((prev) => {
      const list = prev[draftScopeKey];
      if (!list || !list.includes(key)) return prev;
      return {
        ...prev,
        [draftScopeKey]: list.filter((k) => k !== key),
      };
    });
  };

  const handleApplyAiExtracted = ({
    result,
    targetKeys,
  }: {
    result: ExtractSuratResponse;
    targetKeys: string[];
  }) => {
    if (!draftScopeKey) return;

    const nextAiFilled = new Set<string>();

    setDraftsByScope((prev) => {
      const nextScope = { ...(prev[draftScopeKey] ?? {}) };

      // 1. Clear all scanned target keys first so missing data stays strictly empty
      for (const key of targetKeys) {
        nextScope[key] = "";
        if (!isAllCapsVariableKey(key)) {
          const lower = key.toLowerCase();
          for (const siblingKey of scopeFieldKeys) {
            if (siblingKey !== key && siblingKey.toLowerCase() === lower) {
              nextScope[siblingKey] = "";
            }
          }
        }
      }

      // 2. Apply non-empty extracted values (and sync ALL-CAPS variants like NAMA_INSTANSI)
      for (const key of targetKeys) {
        const extractedVal = (result.values[key] ?? "").trim();
        if (!extractedVal) continue;
        propagateCaseVariants(nextScope, key, extractedVal);
        nextAiFilled.add(key);
        if (!isAllCapsVariableKey(key)) {
          const lower = key.toLowerCase();
          for (const siblingKey of scopeFieldKeys) {
            if (
              siblingKey !== key &&
              siblingKey.toLowerCase() === lower &&
              isAllCapsVariableKey(siblingKey)
            ) {
              nextAiFilled.add(siblingKey);
            }
          }
        }
      }

      return {
        ...prev,
        [draftScopeKey]: nextScope,
      };
    });

    setAiFilledByScope((prev) => ({
      ...prev,
      [draftScopeKey]: Array.from(nextAiFilled),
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
    if (!draftScopeKey || !activeTemplate) return;
    const dummy = generateDummyData(fieldDescriptors);
    setDraftsByScope((prev) => {
      const nextScope = { ...(prev[draftScopeKey] ?? {}) };
      for (const [k, v] of Object.entries(dummy)) {
        propagateCaseVariants(nextScope, k, v);
      }
      return {
        ...prev,
        [draftScopeKey]: nextScope,
      };
    });
    setAiFilledByScope((prev) => {
      const list = prev[draftScopeKey];
      if (!list || list.length === 0) return prev;
      const activeKeys = new Set(fieldDescriptors.map((f) => f.key));
      return {
        ...prev,
        [draftScopeKey]: list.filter((k) => !activeKeys.has(k)),
      };
    });
    toast.success("Data dummy berhasil diisikan", {
      description:
        activeTemplate.fileType === "xlsx"
          ? "Siap diunduh sebagai file Excel (.xlsx) atau PDF (.pdf)."
          : "Siap diunduh sebagai file Word (.docx) atau PDF (.pdf).",
    });
  };

  const handleResetForm = () => {
    if (!draftScopeKey) return;
    const activeKeys = new Set(fieldDescriptors.map((f) => f.key));
    setDraftsByScope((prev) => {
      const nextScope = { ...(prev[draftScopeKey] ?? {}) };
      for (const f of fieldDescriptors) {
        delete nextScope[f.key];
      }
      return {
        ...prev,
        [draftScopeKey]: nextScope,
      };
    });
    setAiFilledByScope((prev) => {
      const list = prev[draftScopeKey];
      if (!list || list.length === 0) return prev;
      return {
        ...prev,
        [draftScopeKey]: list.filter((k) => !activeKeys.has(k)),
      };
    });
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

  const handleExportSource = async () => {
    if (!activeTemplate) return;
    setIsExportingSource(true);
    try {
      const isExcel = activeTemplate.fileType === "xlsx";
      const outputName = currentOutputName.trim() || activeTemplate.name;

      const fileName = isExcel
        ? await downloadFilledXlsx({
            templateBuffer: activeTemplate.fileData,
            outputName,
            values: currentValues,
            fields: fieldDescriptors,
          })
        : await downloadFilledDocx({
            templateBuffer: activeTemplate.fileData,
            outputName,
            values: currentValues,
            fields: fieldDescriptors,
          });

      await recordExport({
        templateId: activeTemplate.id,
        templateName: activeTemplate.name,
        format: isExcel ? "xlsx" : "docx",
        fileName,
      });

      toast.success(
        isExcel
          ? "Dokumen Excel (.xlsx) berhasil dibuat"
          : "Dokumen Word (.docx) berhasil dibuat",
        {
          description: `File "${fileName}" telah diunduh.`,
        }
      );
    } catch (err) {
      console.error("Export source document failed:", err);
      toast.error("Gagal memproses dokumen", {
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan pemrosesan.",
      });
    } finally {
      setIsExportingSource(false);
    }
  };

  const handleExportPdf = async () => {
    if (!activeTemplate) return;
    setIsExportingPdf(true);
    try {
      const isExcel = activeTemplate.fileType === "xlsx";

      const filledBuffer = isExcel
        ? renderFilledXlsxBuffer(
            activeTemplate.fileData,
            currentValues,
            fieldDescriptors
          )
        : renderFilledDocxBuffer(
            activeTemplate.fileData,
            currentValues,
            fieldDescriptors
          );

      const sheetIndices = isExcel
        ? getTaggedWorksheetIndices(activeTemplate.fileData)
        : undefined;

      const { fileName } = await downloadFilledPdf({
        filledBuffer,
        fileType: activeTemplate.fileType,
        outputName: currentOutputName.trim() || activeTemplate.name,
        paperSize: activeTemplate.paperSize,
        sheetIndices,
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
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat konversi PDF.",
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleRestoreDefault = async () => {
    const created = await restoreDefaultGroup();
    if (created[0]) {
      setSelectedId(created[0].id);
      router.replace(`/studio?template=${created[0].id}`);
    }
  };

  return (
    <div className="flex min-h-full flex-col bg-slate-50">
      <StudioHeader
        templates={templates}
        selectedTemplateId={selectedId}
        activeFileType={activeTemplate?.fileType ?? "docx"}
        onSelectTemplate={handleSelectTemplate}
        onUploadNew={handleUploadNew}
        onExportSource={handleExportSource}
        onExportPdf={handleExportPdf}
        isExportingSource={isExportingSource}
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
            Unggah template Word (.docx) atau Excel (.xlsx) Anda sendiri, atau pulihkan grup default Pergantian User.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Button onClick={handleUploadNew}>
              <Plus className="h-4 w-4" />
              Upload Template Baru
            </Button>
            <Button variant="outline" onClick={handleRestoreDefault}>
              <RotateCcw className="h-4 w-4" />
              Pulihkan Grup Pergantian User
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex-1">
          <DynamicFormPanel
            template={activeTemplate}
            groupSiblings={groupSiblings}
            onSelectTemplate={handleSelectTemplate}
            fields={fieldDescriptors}
            groupFields={groupFieldDescriptors}
            values={currentValues}
            aiFilledKeys={currentAiFilledKeys}
            outputFileName={currentOutputName}
            onChangeOutputFileName={handleChangeOutputName}
            onChangeValue={handleChangeValue}
            onApplyAiExtracted={handleApplyAiExtracted}
            onFillDummy={handleFillDummy}
            onResetForm={handleResetForm}
            onOpenUpdateModal={() => setIsUpdateModalOpen(true)}
            onExportSource={handleExportSource}
            onExportPdf={handleExportPdf}
            isExportingSource={isExportingSource}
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
