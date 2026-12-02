"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FilePenLine, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTemplates } from "@/context/templates-context";
import { QuickGuideCard } from "./quick-guide-card";
import { StatCards } from "./stat-cards";
import { TemplateCollection } from "./template-collection";

export function DashboardView() {
  const router = useRouter();
  const {
    templates,
    stats,
    isLoading,
    openUploadModal,
    deleteTemplate,
    restoreDefaultGroup,
  } = useTemplates();

  const primaryTemplate =
    templates.find((t) => t.defaultKey === "pergantian-user:dokumen") ??
    templates[0];

  const handleUploadAndOpen = (defaultGroupId?: string) => {
    openUploadModal({
      defaultGroupId,
      onSuccess: (created) => {
        router.push(`/studio?template=${created.id}`);
      },
    });
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Hero / Page Action Bar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="space-y-1">
          <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Selamat datang di Modifile
          </h2>
          <p className="max-w-2xl text-sm text-slate-500">
            Kelola grup dan template surat Word (
            <code className="font-mono text-xs text-slate-700">.docx</code>)
            maupun Excel (
            <code className="font-mono text-xs text-slate-700">.xlsx</code>).
            Modifile mendeteksi dan mengganti variabel{" "}
            <code className="rounded bg-indigo-50 px-1 py-0.5 font-mono text-xs text-indigo-700">
              {"{{variabel}}"}
            </code>{" "}
            secara langsung tanpa merusak format asli dokumen.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          {primaryTemplate && (
            <Button asChild variant="outline" size="lg">
              <Link href={`/studio?template=${primaryTemplate.id}`}>
                <FilePenLine className="h-4 w-4 text-indigo-600" />
                Buka Studio Surat
              </Link>
            </Button>
          )}
          <Button
            size="lg"
            onClick={() => handleUploadAndOpen()}
            className="shadow-sm shadow-indigo-600/25"
          >
            <Plus className="h-4.5 w-4.5" />
            Upload Template Baru
          </Button>
        </div>
      </div>

      {/* 3 Compact Metric Cards */}
      <StatCards stats={stats} isLoading={isLoading} />

      {/* Main Grid: Grouped Template Collection + Quick Guide */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <TemplateCollection
            templates={templates}
            isLoading={isLoading}
            onUploadClick={handleUploadAndOpen}
            onDelete={deleteTemplate}
            onRestoreDefaultGroup={async () => {
              await restoreDefaultGroup();
            }}
          />
        </div>

        <div className="xl:col-span-4">
          <QuickGuideCard />
        </div>
      </div>
    </div>
  );
}
