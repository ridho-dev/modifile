"use client";

import React, { useState } from "react";
import {
  AlignLeft,
  Braces,
  Calendar,
  CheckCircle2,
  FileDown,
  FileText,
  Loader2,
  RefreshCw,
  RotateCcw,
  Type,
  Wand2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn, formatFileSize, formatIndonesianDate } from "@/lib/utils";
import type { FieldDescriptor, TemplateRecord } from "@/types/template";

interface DynamicFormPanelProps {
  template: TemplateRecord;
  fields: FieldDescriptor[];
  values: Record<string, string>;
  outputFileName: string;
  onChangeOutputFileName: (name: string) => void;
  onChangeValue: (key: string, value: string) => void;
  onFillDummy: () => void;
  onResetForm: () => void;
  onOpenUpdateModal: () => void;
  onExportDocx: () => void;
  onExportPdf: () => void;
  isExportingDocx: boolean;
  isExportingPdf: boolean;
}

export function DynamicFormPanel({
  template,
  fields,
  values,
  outputFileName,
  onChangeOutputFileName,
  onChangeValue,
  onFillDummy,
  onResetForm,
  onOpenUpdateModal,
  onExportDocx,
  onExportPdf,
  isExportingDocx,
  isExportingPdf,
}: DynamicFormPanelProps) {
  const [manualDateKeys, setManualDateKeys] = useState<Record<string, boolean>>(
    {}
  );

  const filledCount = fields.filter(
    (f) => (values[f.key] ?? "").trim().length > 0
  ).length;
  const progressPercent =
    fields.length > 0 ? Math.round((filledCount / fields.length) * 100) : 0;

  const isBusy = isExportingDocx || isExportingPdf;

  const toggleDateMode = (key: string) => {
    setManualDateKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5 px-4 py-6 sm:px-6">
      {/* Active Template Info Card + Perbarui Template Action */}
      <Card className="border-slate-200/90 bg-white">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
              <FileText className="h-5 w-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-bold tracking-tight text-slate-900">
                  {template.name}
                </h2>
                <Badge variant="outline" className="text-[11px] text-slate-600">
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
        </CardContent>
      </Card>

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
                Hanya teks bertanda{" "}
                <code className="rounded bg-indigo-50 px-1 py-0.5 font-mono text-[11px] text-indigo-700">
                  {"{{variabel}}"}
                </code>{" "}
                yang diganti di dalam file Word asli.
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
                  {"{{nama_penerima}}"}
                </code>{" "}
                di dokumen Microsoft Word Anda lalu klik{" "}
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
                        {isFilled && (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        )}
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
                                Hasil di surat:{" "}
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
              onClick={onExportDocx}
              disabled={isBusy}
              className="flex-1 border-indigo-200/90 bg-white text-indigo-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800 sm:flex-initial"
            >
              {isExportingDocx ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Memproses Word...</span>
                </>
              ) : (
                <>
                  <FileDown className="h-4 w-4" />
                  <span>Download Word (.docx)</span>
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
