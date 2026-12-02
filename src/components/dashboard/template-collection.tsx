"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Braces,
  FileText,
  LayoutGrid,
  List,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DeleteTemplateDialog } from "@/components/templates/delete-template-dialog";
import { cn, formatDateTimeShort, formatFileSize } from "@/lib/utils";
import type { TemplateSummary } from "@/types/template";

interface TemplateCollectionProps {
  templates: TemplateSummary[];
  isLoading: boolean;
  onUploadClick: () => void;
  onDelete: (id: string, name: string) => Promise<void>;
  onRestoreSample: () => Promise<void>;
}

export function TemplateCollection({
  templates,
  isLoading,
  onUploadClick,
  onDelete,
  onRestoreSample,
}: TemplateCollectionProps) {
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [searchQuery, setSearchQuery] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<TemplateSummary | null>(
    null
  );
  const [isRestoringSample, setIsRestoringSample] = useState(false);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (tpl) =>
        tpl.name.toLowerCase().includes(q) ||
        tpl.originalFileName.toLowerCase().includes(q) ||
        tpl.fields.some((f) => f.toLowerCase().includes(q))
    );
  }, [templates, searchQuery]);

  const handleRestoreSample = async () => {
    setIsRestoringSample(true);
    try {
      await onRestoreSample();
    } finally {
      setIsRestoringSample(false);
    }
  };

  return (
    <section className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <h2 className="text-base font-semibold tracking-tight text-slate-900">
            Koleksi Template Surat
          </h2>
          <Badge variant="secondary" className="tabular-nums">
            {templates.length} Template
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64 sm:flex-initial">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama template atau variabel..."
              className="h-9 pl-9 text-xs"
            />
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shadow-2xs">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-label="Tampilan Grid"
              className={cn(
                "rounded-md p-1.5 transition-colors cursor-pointer",
                viewMode === "grid"
                  ? "bg-indigo-50 text-indigo-600"
                  : "text-slate-400 hover:text-slate-700"
              )}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              aria-label="Tampilan Tabel"
              className={cn(
                "rounded-md p-1.5 transition-colors cursor-pointer",
                viewMode === "table"
                  ? "bg-indigo-50 text-indigo-600"
                  : "text-slate-400 hover:text-slate-700"
              )}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Loading Skeleton */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2].map((idx) => (
            <Card key={idx} className="overflow-hidden">
              <CardContent className="space-y-3 p-5">
                <div className="h-5 w-2/3 animate-pulse rounded bg-slate-200/80" />
                <div className="h-4 w-1/2 animate-pulse rounded bg-slate-100" />
                <div className="flex gap-2 pt-2">
                  <div className="h-6 w-24 animate-pulse rounded bg-slate-100" />
                  <div className="h-6 w-24 animate-pulse rounded bg-slate-100" />
                </div>
                <div className="h-9 w-full animate-pulse rounded-lg bg-slate-100 pt-2" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : templates.length === 0 ? (
        /* Empty State */
        <Card className="border-dashed border-slate-300 bg-white/80">
          <CardContent className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <FileText className="h-6 w-6" />
            </div>
            <h3 className="text-base font-semibold text-slate-900">
              Belum ada template tersimpan
            </h3>
            <p className="mt-1 max-w-md text-sm text-slate-500">
              Unggah file Word (.docx) Anda sendiri atau muat ulang template surat contoh bawaan untuk mulai mencoba Studio Surat.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <Button onClick={onUploadClick}>
                <Plus className="h-4 w-4" />
                Upload Template Baru
              </Button>
              <Button
                variant="outline"
                onClick={handleRestoreSample}
                disabled={isRestoringSample}
              >
                <RotateCcw className="h-4 w-4" />
                {isRestoringSample
                  ? "Menyiapkan..."
                  : "Muat Template Contoh Bawaan"}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : filteredTemplates.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center">
            <p className="text-sm font-medium text-slate-700">
              Tidak ditemukan template untuk &ldquo;{searchQuery}&rdquo;
            </p>
            <Button
              variant="link"
              size="sm"
              className="mt-1"
              onClick={() => setSearchQuery("")}
            >
              Reset pencarian
            </Button>
          </CardContent>
        </Card>
      ) : viewMode === "grid" ? (
        /* Grid View */
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredTemplates.map((tpl) => {
            const visibleTags = tpl.fields.slice(0, 3);
            const remainingCount = Math.max(
              0,
              tpl.fields.length - visibleTags.length
            );

            return (
              <Card
                key={tpl.id}
                className="group flex flex-col justify-between transition-all duration-150 hover:border-indigo-200 hover:shadow-md hover:shadow-indigo-950/5"
              >
                <CardContent className="flex flex-1 flex-col p-5">
                  {/* Top Row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100 transition-colors group-hover:bg-indigo-600 group-hover:text-white group-hover:ring-indigo-600">
                        <FileText className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="truncate text-[15px] font-semibold text-slate-900">
                            {tpl.name}
                          </h3>
                          {tpl.isSample && (
                            <Badge variant="default" className="text-[10px]">
                              <Sparkles className="h-2.5 w-2.5" />
                              Contoh Bawaan
                            </Badge>
                          )}
                        </div>
                        <p
                          className="mt-0.5 truncate font-mono text-xs text-slate-500"
                          title={tpl.originalFileName}
                        >
                          {tpl.originalFileName}
                        </p>
                      </div>
                    </div>

                    <Badge
                      variant="outline"
                      className="shrink-0 text-[11px] font-medium text-slate-600"
                    >
                      {tpl.paperSize?.label ?? "A4"}
                    </Badge>
                  </div>

                  {/* Field Count & Metadata */}
                  <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-1 font-medium text-slate-700">
                      <Braces className="h-3.5 w-3.5 text-indigo-600" />
                      {tpl.fields.length} Variabel terdeteksi
                    </span>
                    <span className="text-slate-300">•</span>
                    <span>{formatFileSize(tpl.fileSize)}</span>
                    <span className="text-slate-300">•</span>
                    <span>{formatDateTimeShort(tpl.createdAt)}</span>
                  </div>

                  {/* Variable Preview Chips */}
                  {tpl.fields.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {visibleTags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-600"
                        >
                          {`{{${tag}}}`}
                        </span>
                      ))}
                      {remainingCount > 0 && (
                        <span className="rounded-md bg-indigo-50/70 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                          +{remainingCount} lainnya
                        </span>
                      )}
                    </div>
                  )}

                  {/* Quick Actions */}
                  <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4">
                    <Button asChild className="flex-1" size="sm">
                      <Link href={`/studio?template=${tpl.id}`}>
                        <span>Gunakan Template</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setDeleteTarget(tpl)}
                      className="text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                      aria-label={`Hapus template ${tpl.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Hapus</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        /* Table View */
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/80 text-xs font-semibold text-slate-500">
                  <th className="px-5 py-3">Nama Template</th>
                  <th className="px-4 py-3">File Asli (.docx)</th>
                  <th className="px-4 py-3">Variabel</th>
                  <th className="px-4 py-3">Kertas</th>
                  <th className="px-5 py-3 text-right">Aksi Cepat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredTemplates.map((tpl) => (
                  <tr
                    key={tpl.id}
                    className="transition-colors hover:bg-slate-50/70"
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                          <FileText className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                            <span>{tpl.name}</span>
                            {tpl.isSample && (
                              <Badge variant="default" className="text-[10px]">
                                Contoh
                              </Badge>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-400">
                            {formatDateTimeShort(tpl.createdAt)}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600">
                      <div>{tpl.originalFileName}</div>
                      <div className="text-[11px] text-slate-400">
                        {formatFileSize(tpl.fileSize)}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge variant="secondary" className="tabular-nums">
                        {tpl.fields.length} field
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {tpl.paperSize?.label ?? "A4"}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Button asChild size="sm">
                          <Link href={`/studio?template=${tpl.id}`}>
                            Gunakan Template
                          </Link>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setDeleteTarget(tpl)}
                          className="text-slate-400 hover:bg-red-50 hover:text-red-600"
                          aria-label={`Hapus template ${tpl.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <DeleteTemplateDialog
        template={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async (tpl) => {
          await onDelete(tpl.id, tpl.name);
        }}
      />
    </section>
  );
}
