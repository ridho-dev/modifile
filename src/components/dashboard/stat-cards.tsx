"use client";

import React from "react";
import { Clock, FileCheck2, FolderKanban } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { formatRelativeTime } from "@/lib/utils";
import type { DashboardStats } from "@/types/template";

interface StatCardsProps {
  stats: DashboardStats;
  isLoading: boolean;
}

export function StatCards({ stats, isLoading }: StatCardsProps) {
  const lastActivityTime = stats.lastActivity
    ? formatRelativeTime(stats.lastActivity.timestamp)
    : "Belum ada";

  const lastActivityDetail = stats.lastActivity
    ? stats.lastActivity.details
    : "Unggah atau export dokumen pertama Anda";

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {/* Total Template Tersimpan */}
      <Card className="transition-shadow hover:shadow-md hover:shadow-slate-200/60">
        <CardContent className="p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">
                Total Template Tersimpan
              </p>
              <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                {isLoading ? "—" : stats.totalTemplates}
              </p>
              <p className="mt-1.5 text-xs text-slate-500">
                Dokumen Word (.docx) &amp; Excel (.xlsx)
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
              <FolderKanban className="h-5 w-5" />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Surat Dibuat */}
      <Card className="transition-shadow hover:shadow-md hover:shadow-slate-200/60">
        <CardContent className="p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">Surat Dibuat</p>
              <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                {isLoading ? "—" : stats.totalGeneratedLetters}
              </p>
              <p className="mt-1.5 text-xs text-slate-500">
                Total dokumen di-export (.docx, .xlsx &amp; .pdf)
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
              <FileCheck2 className="h-5 w-5" />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Aktivitas Terakhir */}
      <Card className="transition-shadow hover:shadow-md hover:shadow-slate-200/60">
        <CardContent className="p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-slate-500">
                Aktivitas Terakhir
              </p>
              <p className="mt-2 truncate text-2xl font-bold tracking-tight text-slate-900">
                {isLoading ? "—" : lastActivityTime}
              </p>
              <p
                className="mt-1.5 truncate text-xs text-slate-500"
                title={lastActivityDetail}
              >
                {lastActivityDetail}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-100">
              <Clock className="h-5 w-5" />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
