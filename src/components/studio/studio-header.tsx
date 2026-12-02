"use client";

import React from "react";
import {
  FileDown,
  FileSpreadsheet,
  FileText,
  Loader2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { TemplateFileType, TemplateSummary } from "@/types/template";

interface StudioHeaderProps {
  templates: TemplateSummary[];
  selectedTemplateId: string | null;
  activeFileType: TemplateFileType;
  onSelectTemplate: (templateId: string) => void;
  onUploadNew: () => void;
  onExportSource: () => void;
  onExportPdf: () => void;
  isExportingSource: boolean;
  isExportingPdf: boolean;
  hasActiveTemplate: boolean;
}

export function StudioHeader({
  templates,
  selectedTemplateId,
  activeFileType,
  onSelectTemplate,
  onUploadNew,
  onExportSource,
  onExportPdf,
  isExportingSource,
  isExportingPdf,
  hasActiveTemplate,
}: StudioHeaderProps) {
  const isBusy = isExportingSource || isExportingPdf;
  const isExcel = activeFileType === "xlsx";

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-white px-4 py-3 sm:px-6">
      {/* Left: Template Selector + Upload */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
        <div className="w-full min-w-[220px] max-w-[380px] sm:w-auto sm:min-w-[290px]">
          <Select
            value={selectedTemplateId ?? ""}
            onValueChange={onSelectTemplate}
            disabled={templates.length === 0}
          >
            <SelectTrigger aria-label="Pilih template surat">
              <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
                {isExcel ? (
                  <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <FileText className="h-4 w-4 shrink-0 text-indigo-600" />
                )}
                <span className="truncate whitespace-nowrap">
                  <SelectValue placeholder="Pilih template tersimpan..." />
                </span>
              </div>
            </SelectTrigger>
            <SelectContent>
              {templates.map((tpl) => (
                <SelectItem key={tpl.id} value={tpl.id}>
                  <span className="font-medium">{tpl.name}</span>
                  <span className="ml-2 text-xs text-slate-400">
                    ({tpl.fileType === "xlsx" ? ".xlsx" : ".docx"} ·{" "}
                    {tpl.fields.length} variabel)
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button
          type="button"
          variant="outline"
          size="default"
          onClick={onUploadNew}
        >
          <Upload className="h-4 w-4 text-indigo-600" />
          <span className="hidden sm:inline">Upload Template Baru</span>
          <span className="sm:hidden">Upload</span>
        </Button>
      </div>

      {/* Right: Download Word/Excel & PDF Actions */}
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={onExportSource}
          disabled={!hasActiveTemplate || isBusy}
          className={
            isExcel
              ? "border-emerald-200/90 text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
              : "border-indigo-200/90 text-indigo-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800"
          }
        >
          {isExportingSource ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{isExcel ? "Memproses Excel..." : "Memproses Word..."}</span>
            </>
          ) : (
            <>
              <FileDown className="h-4 w-4" />
              <span>
                {isExcel ? "Download Excel (.xlsx)" : "Download Word (.docx)"}
              </span>
            </>
          )}
        </Button>

        <Button
          type="button"
          onClick={onExportPdf}
          disabled={!hasActiveTemplate || isBusy}
          className="shadow-sm shadow-indigo-600/20"
        >
          {isExportingPdf ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Mengonversi PDF...</span>
            </>
          ) : (
            <>
              <FileDown className="h-4 w-4" />
              <span>Download PDF (.pdf)</span>
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
