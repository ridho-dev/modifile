import React, { Suspense } from "react";
import type { Metadata } from "next";
import { Loader2 } from "lucide-react";
import { PdfToolsWorkspace } from "@/components/pdf-tools/pdf-tools-workspace";

export const metadata: Metadata = {
  title: "Kelola PDF — Modifile",
  description:
    "Workspace manajemen dan manipulasi dokumen PDF lengkap di browser: gabung, pisah berdasarkan rentang/interval/bookmark, susun ulang, putar, hapus, sisipkan halaman & lampiran, serta ekstrak halaman.",
};

function PdfToolsFallback() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 bg-slate-50">
      <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
      <p className="text-sm font-medium text-slate-600">
        Menyiapkan Workspace Kelola PDF...
      </p>
    </div>
  );
}

export default function PdfToolsPage() {
  return (
    <Suspense fallback={<PdfToolsFallback />}>
      <PdfToolsWorkspace />
    </Suspense>
  );
}
