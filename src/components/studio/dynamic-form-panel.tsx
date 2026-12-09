"use client";

import React, { useState } from "react";
import {
  AlignLeft,
  Braces,
  Calendar,
  CheckCircle2,
  FileDown,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Info,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Type,
  Wand2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ExtractSuratResponse } from "@/lib/ai/types";
import { cn, formatFileSize, formatIndonesianDate } from "@/lib/utils";
import type {
  FieldDescriptor,
  TemplateRecord,
  TemplateSummary,
} from "@/types/template";
import { AiSuratExtractorCard } from "./ai-surat-extractor-card";

interface DynamicFormPanelProps {
  template: TemplateRecord;
  groupSiblings: TemplateSummary[];
  onSelectTemplate: (templateId: string) => void;
  fields: FieldDescriptor[];
  groupFields: FieldDescriptor[];
  values: Record<string, string>;
  aiFilledKeys: Set<string>;
  outputFileName: string;
  onChangeOutputFileName: (name: string) => void;
  onChangeValue: (key: string, value: string) => void;
  onApplyAiExtracted: (params: {
    result: ExtractSuratResponse;
    targetKeys: string[];
  }) => void;
  onFillDummy: () => void;
  onResetForm: () => void;
  onOpenUpdateModal: () => void;
  onExportSource: () => void;
  onExportPdf: () => void;
  isExportingSource: boolean;
  isExportingPdf: boolean;
}

export function DynamicFormPanel({
  template,
  groupSiblings,
  onSelectTemplate,
  fields,
  groupFields,
  values,
  aiFilledKeys,
  outputFileName,
  onChangeOutputFileName,
  onChangeValue,
  onApplyAiExtracted,
  onFillDummy,
  onResetForm,
  onOpenUpdateModal,
  onExportSource,
  onExportPdf,
  isExportingSource,
  isExportingPdf,
}: DynamicFormPanelProps) {
  const [manualDateKeys, setManualDateKeys] = useState<Record<string, boolean>>(
    {}
  );

  const isExcel = template.fileType === "xlsx";
  const filledCount = fields.filter(
    (f) => (values[f.key] ?? "").trim().length > 0
  ).length;
  const progressPercent =
    fields.length > 0 ? Math.round((filledCount / fields.length) * 100) : 0;

  const isBusy = isExportingSource || isExportingPdf;

  const toggleDateMode = (key: string) => {
    setManualDateKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5 px-4 py-6 sm:px-6">
      {/* Group Document Switcher (shown when active template belongs to a group) */}
      {template.groupName && groupSiblings.length > 1 && (
        <div className="rounded-2xl border border-indigo-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-indigo-600 text-white">
                <FolderKanban className="h-3.5 w-3.5" />
              </span>
              <span className="text-xs font-semibold text-slate-900">
                Grup: {template.groupName}
              </span>
              <Badge variant="default" className="text-[10px]">
                {groupSiblings.length} Dokumen
              </Badge>
            </div>
            <span className="text-[11px] text-slate-500">
              Variabel bernama sama otomatis tersinkron antar-dokumen
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {groupSiblings.map((doc, idx) => {
              const isCurrent = doc.id === template.id;
              const docIsExcel = doc.fileType === "xlsx";
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onSelectTemplate(doc.id)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer",
                    isCurrent
                      ? docIsExcel
                        ? "border-emerald-300 bg-emerald-50/70 shadow-2xs ring-1 ring-emerald-200"
                        : "border-indigo-300 bg-indigo-50/70 shadow-2xs ring-1 ring-indigo-200"
                      : "border-slate-200/80 bg-slate-50/50 hover:border-slate-300 hover:bg-white"
                  )}
                >
                  <div
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                      docIsExcel
                        ? isCurrent
                          ? "bg-emerald-600 text-white"
                          : "bg-emerald-50 text-emerald-600"
                        : isCurrent
                          ? "bg-indigo-600 text-white"
                          : "bg-indigo-50 text-indigo-600"
                    )}
                  >
                    {docIsExcel ? (
                      <FileSpreadsheet className="h-4 w-4" />
                    ) : (
                      <FileText className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-slate-900">
                        {idx + 1}. {doc.name}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-500">
                      <span>{docIsExcel ? "Excel (.xlsx)" : "Word (.docx)"}</span>
                      <span>•</span>
                      <span>{doc.fields.length} variabel</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Template Info Card + Perbarui Template Action */}
      <Card className="overflow-hidden border-slate-200/90 bg-white">
        <CardContent className="p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3.5">
              <div
                className={cn(
                  "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1",
                  isExcel
                    ? "bg-emerald-50 text-emerald-600 ring-emerald-100"
                    : "bg-indigo-50 text-indigo-600 ring-indigo-100"
                )}
              >
                {isExcel ? (
                  <FileSpreadsheet className="h-5 w-5" />
                ) : (
                  <FileText className="h-5 w-5" />
                )}
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-base font-bold tracking-tight text-slate-900">
                    {template.name}
                  </h2>
                  <Badge
                    variant={isExcel ? "success" : "default"}
                    className="text-[11px]"
                  >
                    {isExcel ? "Excel (.xlsx)" : "Word (.docx)"}
                  </Badge>
                  <Badge
                    variant="outline"
                    className="text-[11px] text-slate-600"
                  >
                    {template.paperSize?.label ?? "A4"}
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="truncate font-mono">
                    {template.originalFileName}
                  </span>
                  <span className="text-slate-300">•</span>
                  <span>{formatFileSize(template.fileSize)}</span>
                  <span className="text-slate-300">•</span>
                  <span className="font-medium text-indigo-700">
                    {fields.length} variabel terdeteksi
                  </span>
                </div>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenUpdateModal}
              className="shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5 text-indigo-600" />
              <span>Perbarui Template</span>
            </Button>
          </div>

          {template.isPlaceholder && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Dokumen ini masih menggunakan template awal. Klik{" "}
                <button
                  type="button"
                  onClick={onOpenUpdateModal}
                  className="font-semibold underline underline-offset-2 hover:text-amber-950 cursor-pointer"
                >
                  Perbarui Template
                </button>{" "}
                untuk mengunggah file{" "}
                <code className="font-mono font-medium">
                  {isExcel ? ".xlsx" : ".docx"}
                </code>{" "}
                asli Anda.
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Gemini AI Incoming Regional Letter Auto-Fill Card */}
      <AiSuratExtractorCard
        template={template}
        groupSiblings={groupSiblings}
        activeFields={fields}
        groupFields={groupFields}
        onApplyExtracted={onApplyAiExtracted}
      />

      {/* Main Dynamic Variable Form Card */}
      <Card className="overflow-hidden border-slate-200/90 bg-white">
        <CardHeader className="space-y-3 border-b border-slate-100 bg-slate-50/60 px-5 py-4 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  Isi Variabel Dokumen
                </h3>
                <Badge
                  variant={
                    fields.length > 0 && filledCount === fields.length
                      ? "success"
                      : "default"
                  }
                  className="tabular-nums"
                >
                  {filledCount} / {fields.length} terisi
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {isExcel ? (
                  <>
                    Hanya isi sel bertanda{" "}
                    <code className="rounded bg-emerald-50 px-1 py-0.5 font-mono text-[11px] text-emerald-700">
                      {"{{variabel}}"}
                    </code>{" "}
                    yang diganti di dalam file Excel asli.
                  </>
                ) : (
                  <>
                    Hanya teks bertanda{" "}
                    <code className="rounded bg-indigo-50 px-1 py-0.5 font-mono text-[11px] text-indigo-700">
                      {"{{variabel}}"}
                    </code>{" "}
                    yang diganti di dalam file Word asli.
                  </>
                )}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="soft"
                size="sm"
                onClick={onFillDummy}
                disabled={fields.length === 0}
              >
                <Wand2 className="h-3.5 w-3.5" />
                Isi Data Dummy
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onResetForm}
                disabled={filledCount === 0}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Form
              </Button>
            </div>
          </div>

          {fields.length > 0 && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
              <div
                className={cn(
                  "h-full rounded-full transition-all duration-300",
                  progressPercent === 100 ? "bg-emerald-500" : "bg-indigo-600"
                )}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          )}
        </CardHeader>

        <CardContent className="p-5 sm:p-6">
          {fields.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-12 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-white text-slate-400 shadow-2xs ring-1 ring-slate-200/80">
                <Braces className="h-5 w-5" />
              </div>
              <h4 className="text-sm font-semibold text-slate-800">
                Tidak ada tag {"{{variabel}}"} terdeteksi
              </h4>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                Tambahkan penanda seperti{" "}
                <code className="rounded bg-indigo-50 px-1 py-0.5 font-mono text-indigo-700">
                  {"{{nomor_surat}}"}
                </code>{" "}
                atau{" "}
                <code className="rounded bg-indigo-50 px-1 py-0.5 font-mono text-indigo-700">
                  {"{{nama_instansi}}"}
                </code>{" "}
                di dokumen Anda lalu klik{" "}
                <span className="font-semibold text-slate-700">
                  Perbarui Template
                </span>
                .
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-2">
              {fields.map((field) => {
                const currentValue = values[field.key] ?? "";
                const isFilled = currentValue.trim().length > 0;
                const isManualDate = Boolean(manualDateKeys[field.key]);
                const isDatePicker = field.type === "date" && !isManualDate;
                const isTextarea = field.type === "textarea";

                const FieldIcon =
                  field.type === "date"
                    ? Calendar
                    : isTextarea
                      ? AlignLeft
                      : Type;

                return (
                  <div
                    key={field.key}
                    className={cn(
                      "space-y-1.5",
                      isTextarea && "md:col-span-2"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Label
                        htmlFor={`field-${field.key}`}
                        className="flex items-center gap-1.5 text-[13px] font-medium text-slate-800"
                      >
                        <FieldIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>{field.label}</span>
                        {isFilled && aiFilledKeys.has(field.key) ? (
                          <span className="inline-flex items-center gap-0.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-600">
                            <Sparkles className="h-2.5 w-2.5" />
                            AI
                          </span>
                        ) : isFilled ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        ) : null}
                      </Label>
                      <code className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                        {`{{${field.key}}}`}
                      </code>
                    </div>

                    {isTextarea ? (
                      <Textarea
                        id={`field-${field.key}`}
                        rows={3}
                        value={currentValue}
                        onChange={(e) =>
                          onChangeValue(field.key, e.target.value)
                        }
                        placeholder={field.placeholder}
                      />
                    ) : isDatePicker ? (
                      <div className="space-y-1">
                        <Input
                          id={`field-${field.key}`}
                          type="date"
                          value={
                            /^\d{4}-\d{2}-\d{2}$/.test(currentValue)
                              ? currentValue
                              : ""
                          }
                          onChange={(e) =>
                            onChangeValue(field.key, e.target.value)
                          }
                        />
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-indigo-600">
                            {isFilled &&
                            /^\d{4}-\d{2}-\d{2}$/.test(currentValue) ? (
                              <>
                                Hasil di dokumen:{" "}
                                <span className="font-semibold">
                                  {formatIndonesianDate(currentValue)}
                                </span>
                              </>
                            ) : (
                              <span className="text-slate-400">
                                Otomatis diformat ke tanggal Indonesia
                              </span>
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleDateMode(field.key)}
                            className="shrink-0 font-medium text-slate-500 hover:text-indigo-600 cursor-pointer"
                          >
                            Ketik manual
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <Input
                          id={`field-${field.key}`}
                          type="text"
                          value={currentValue}
                          onChange={(e) =>
                            onChangeValue(field.key, e.target.value)
                          }
                          placeholder={field.placeholder}
                        />
                        {field.type === "date" && isManualDate && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => toggleDateMode(field.key)}
                              className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700 cursor-pointer"
                            >
                              Gunakan kalender
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>

        {/* Bottom Output Filename & Download Actions */}
        <CardFooter className="flex flex-col items-stretch justify-between gap-4 border-t border-slate-100 bg-slate-50/70 px-5 py-4 lg:flex-row lg:items-end lg:px-6">
          <div className="w-full space-y-1.5 lg:max-w-xs">
            <Label
              htmlFor="output-filename-input"
              className="text-xs font-medium text-slate-600"
            >
              Nama File Hasil
            </Label>
            <Input
              id="output-filename-input"
              value={outputFileName}
              onChange={(e) => onChangeOutputFileName(e.target.value)}
              placeholder={template.name}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={onExportSource}
              disabled={isBusy}
              className={cn(
                "flex-1 bg-white sm:flex-initial",
                isExcel
                  ? "border-emerald-200/90 text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
                  : "border-indigo-200/90 text-indigo-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800"
              )}
            >
              {isExportingSource ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    {isExcel ? "Memproses Excel..." : "Memproses Word..."}
                  </span>
                </>
              ) : (
                <>
                  <FileDown className="h-4 w-4" />
                  <span>
                    {isExcel
                      ? "Download Excel (.xlsx)"
                      : "Download Word (.docx)"}
                  </span>
                </>
              )}
            </Button>

            <Button
              type="button"
              size="lg"
              onClick={onExportPdf}
              disabled={isBusy}
              className="flex-1 shadow-sm shadow-indigo-600/20 sm:flex-initial"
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
        </CardFooter>
      </Card>
    </div>
  );
}
