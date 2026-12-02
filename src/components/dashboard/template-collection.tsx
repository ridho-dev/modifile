"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Braces,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  LayoutGrid,
  List,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { DeleteTemplateDialog } from "@/components/templates/delete-template-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DEFAULT_GROUP_PERGANTIAN_USER } from "@/lib/storage";
import { cn, formatDateTimeShort, formatFileSize } from "@/lib/utils";
import type { TemplateSummary } from "@/types/template";

interface TemplateCollectionProps {
  templates: TemplateSummary[];
  isLoading: boolean;
  onUploadClick: (defaultGroupId?: string) => void;
  onDelete: (id: string, name: string) => Promise<void>;
  onRestoreDefaultGroup: () => Promise<void>;
}

export function TemplateCollection({
  templates,
  isLoading,
  onUploadClick,
  onDelete,
  onRestoreDefaultGroup,
}: TemplateCollectionProps) {
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [searchQuery, setSearchQuery] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<TemplateSummary | null>(
    null
  );
  const [isRestoring, setIsRestoring] = useState(false);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (tpl) =>
        tpl.name.toLowerCase().includes(q) ||
        tpl.originalFileName.toLowerCase().includes(q) ||
        (tpl.groupName?.toLowerCase().includes(q) ?? false) ||
        tpl.fields.some((f) => f.toLowerCase().includes(q))
    );
  }, [templates, searchQuery]);

  // Separate grouped templates (e.g. "Pergantian User") from standalone templates
  const { groupedSections, standaloneTemplates, hasAllDefaultGroupDocs } =
    useMemo(() => {
      const groupMap = new Map<
        string,
        { id: string; name: string; items: TemplateSummary[] }
      >();
      const standalone: TemplateSummary[] = [];

      for (const tpl of filteredTemplates) {
        if (tpl.groupId) {
          const existing = groupMap.get(tpl.groupId);
          if (existing) {
            existing.items.push(tpl);
          } else {
            groupMap.set(tpl.groupId, {
              id: tpl.groupId,
              name: tpl.groupName ?? tpl.groupId,
              items: [tpl],
            });
          }
        } else {
          standalone.push(tpl);
        }
      }

      for (const group of groupMap.values()) {
        group.items.sort(
          (a, b) => (a.groupOrder ?? 99) - (b.groupOrder ?? 99)
        );
      }

      const defaultKeys = new Set(
        templates.map((t) => t.defaultKey).filter(Boolean)
      );
      const allPresent =
        defaultKeys.has("pergantian-user:dokumen") &&
        defaultKeys.has("pergantian-user:form-user") &&
        defaultKeys.has("pergantian-user:bast");

      return {
        groupedSections: Array.from(groupMap.values()),
        standaloneTemplates: standalone,
        hasAllDefaultGroupDocs: allPresent,
      };
    }, [filteredTemplates, templates]);

  const handleRestore = async () => {
    setIsRestoring(true);
    try {
      await onRestoreDefaultGroup();
    } finally {
      setIsRestoring(false);
    }
  };

  const renderTemplateCard = (
    tpl: TemplateSummary,
    orderIndex?: number
  ) => {
    const isExcel = tpl.fileType === "xlsx";
    const visibleTags = tpl.fields.slice(0, 3);
    const remainingCount = Math.max(0, tpl.fields.length - visibleTags.length);

    return (
      <Card
        key={tpl.id}
        className="group flex flex-col justify-between transition-all duration-150 hover:border-indigo-200 hover:shadow-md hover:shadow-indigo-950/5"
      >
        <CardContent className="flex flex-1 flex-col p-4 sm:p-5">
          {/* Top Row */}
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex min-w-0 items-start gap-3">
              <div
                className={cn(
                  "relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 transition-colors",
                  isExcel
                    ? "bg-emerald-50 text-emerald-600 ring-emerald-100 group-hover:bg-emerald-600 group-hover:text-white group-hover:ring-emerald-600"
                    : "bg-indigo-50 text-indigo-600 ring-indigo-100 group-hover:bg-indigo-600 group-hover:text-white group-hover:ring-indigo-600"
                )}
              >
                {isExcel ? (
                  <FileSpreadsheet className="h-5 w-5" />
                ) : (
                  <FileText className="h-5 w-5" />
                )}
                {orderIndex !== undefined && (
                  <span className="absolute -left-1.5 -top-1.5 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white ring-2 ring-white">
                    {orderIndex}
                  </span>
                )}
              </div>

              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold text-slate-900 sm:text-[15px]">
                  {tpl.name}
                </h3>
                <p
                  className="mt-0.5 truncate font-mono text-[11px] text-slate-500"
                  title={tpl.originalFileName}
                >
                  {tpl.originalFileName}
                </p>
              </div>
            </div>
          </div>

          {/* Badges Row */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <Badge
              variant={isExcel ? "success" : "default"}
              className="text-[10px]"
            >
              {isExcel ? "Excel (.xlsx)" : "Word (.docx)"}
            </Badge>

            {tpl.isPlaceholder ? (
              <Badge variant="warning" className="text-[10px]">
                Template Awal
              </Badge>
            ) : (
              <Badge variant="outline" className="text-[10px] text-slate-600">
                {tpl.paperSize?.label ?? "A4"}
              </Badge>
            )}

            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
              <Braces className="h-3 w-3 text-indigo-600" />
              {tpl.fields.length} Variabel
            </span>
          </div>

          {/* Variable Preview Chips */}
          {tpl.fields.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1">
              {visibleTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded border border-slate-200/80 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-600"
                >
                  {`{{${tag}}}`}
                </span>
              ))}
              {remainingCount > 0 && (
                <span className="rounded bg-indigo-50/70 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                  +{remainingCount} lainnya
                </span>
              )}
            </div>
          )}

          {/* Quick Actions */}
          <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3.5">
            <Button asChild className="flex-1" size="sm">
              <Link href={`/studio?template=${tpl.id}`}>
                <span>Gunakan Template</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => setDeleteTarget(tpl)}
              className="text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
              aria-label={`Hapus template ${tpl.name}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <section className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-base font-semibold tracking-tight text-slate-900">
            Koleksi Template Surat
          </h2>
          <Badge variant="secondary" className="tabular-nums">
            {templates.length} Dokumen
          </Badge>
          {!isLoading && !hasAllDefaultGroupDocs && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleRestore}
              disabled={isRestoring}
              className="h-7 px-2 text-xs text-indigo-600 hover:bg-indigo-50 hover:text-indigo-700"
            >
              <RotateCcw className="h-3 w-3" />
              {isRestoring ? "Memulihkan..." : "Pulihkan Grup Default"}
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64 sm:flex-initial">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari grup, template, atau variabel..."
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
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[1, 2, 3].map((idx) => (
            <Card key={idx} className="overflow-hidden">
              <CardContent className="space-y-3 p-5">
                <div className="h-5 w-2/3 animate-pulse rounded bg-slate-200/80" />
                <div className="h-4 w-1/2 animate-pulse rounded bg-slate-100" />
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
              Unggah file Word (.docx) / Excel (.xlsx) Anda atau pulihkan grup default Pergantian User.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <Button onClick={() => onUploadClick()}>
                <Plus className="h-4 w-4" />
                Upload Template Baru
              </Button>
              <Button
                variant="outline"
                onClick={handleRestore}
                disabled={isRestoring}
              >
                <RotateCcw className="h-4 w-4" />
                {isRestoring
                  ? "Menyiapkan..."
                  : "Pulihkan Grup Pergantian User"}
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
        <div className="space-y-6">
          {/* Grouped Template Sections (Default: Pergantian User) */}
          {groupedSections.map((group) => {
            const firstDoc = group.items[0];
            return (
              <div
                key={group.id}
                className="rounded-2xl border border-indigo-200/80 bg-gradient-to-b from-indigo-50/40 via-white to-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5"
              >
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs shadow-indigo-600/25">
                      <FolderKanban className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold tracking-tight text-slate-900">
                          {group.name}
                        </h3>
                        <Badge variant="default" className="text-[11px]">
                          Grup Default · {group.items.length} Dokumen
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {group.id === DEFAULT_GROUP_PERGANTIAN_USER.id
                          ? DEFAULT_GROUP_PERGANTIAN_USER.description
                          : `Koleksi dokumen dalam grup ${group.name}.`}
                      </p>
                    </div>
                  </div>

                  {firstDoc && (
                    <Button asChild variant="soft" size="sm" className="shrink-0">
                      <Link href={`/studio?template=${firstDoc.id}`}>
                        <span>Buka Grup di Studio</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
                  {group.items.map((tpl, idx) =>
                    renderTemplateCard(tpl, idx + 1)
                  )}
                </div>
              </div>
            );
          })}

          {/* Standalone Templates */}
          {standaloneTemplates.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Template Lainnya
                </h3>
                <Badge variant="outline" className="text-[10px]">
                  {standaloneTemplates.length}
                </Badge>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {standaloneTemplates.map((tpl) => renderTemplateCard(tpl))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Table View */
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/80 text-xs font-semibold text-slate-500">
                  <th className="px-5 py-3">Nama Template</th>
                  <th className="px-4 py-3">Grup</th>
                  <th className="px-4 py-3">Format &amp; File Asli</th>
                  <th className="px-4 py-3">Variabel</th>
                  <th className="px-5 py-3 text-right">Aksi Cepat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredTemplates.map((tpl) => {
                  const isExcel = tpl.fileType === "xlsx";
                  return (
                    <tr
                      key={tpl.id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={cn(
                              "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                              isExcel
                                ? "bg-emerald-50 text-emerald-600"
                                : "bg-indigo-50 text-indigo-600"
                            )}
                          >
                            {isExcel ? (
                              <FileSpreadsheet className="h-4 w-4" />
                            ) : (
                              <FileText className="h-4 w-4" />
                            )}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                              <span>{tpl.name}</span>
                              {tpl.isPlaceholder && (
                                <Badge variant="warning" className="text-[10px]">
                                  Awal
                                </Badge>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-400">
                              {formatDateTimeShort(tpl.createdAt)}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        {tpl.groupName ? (
                          <Badge variant="default" className="text-[11px]">
                            {tpl.groupName}
                          </Badge>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-600">
                        <div className="flex items-center gap-1.5">
                          <Badge
                            variant={isExcel ? "success" : "secondary"}
                            className="font-sans text-[10px]"
                          >
                            {isExcel ? ".xlsx" : ".docx"}
                          </Badge>
                          <span className="max-w-[200px] truncate">
                            {tpl.originalFileName}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {formatFileSize(tpl.fileSize)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant="secondary" className="tabular-nums">
                          {tpl.fields.length} field
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Button asChild size="sm">
                            <Link href={`/studio?template=${tpl.id}`}>
                              Gunakan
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
                  );
                })}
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
