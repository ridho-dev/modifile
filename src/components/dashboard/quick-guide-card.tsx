"use client";

import React, { useState } from "react";
import {
  BookOpen,
  Calendar,
  Copy,
  Download,
  AlignLeft,
  Type,
  Check,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { downloadRawDocx } from "@/lib/docx/generator";
import {
  generateSampleDocxArrayBuffer,
  SAMPLE_TEMPLATE_FILENAME,
} from "@/lib/docx/sample-template";

const EXAMPLE_TAGS = [
  {
    tag: "{{nomor_surat}}",
    label: "Teks Biasa",
    hint: "Menjadi input teks standar",
    icon: Type,
  },
  {
    tag: "{{nama_penerima}}",
    label: "Teks Biasa",
    hint: 'Label otomatis: "Nama Penerima"',
    icon: Type,
  },
  {
    tag: "{{tanggal}}",
    label: "Pemilih Tanggal",
    hint: "Kata 'tanggal' otomatis menjadi date picker",
    icon: Calendar,
  },
  {
    tag: "{{alamat}}",
    label: "Area Teks Panjang",
    hint: "Kata 'alamat' / 'keterangan' menjadi textarea",
    icon: AlignLeft,
  },
];

export function QuickGuideCard() {
  const [copiedTag, setCopiedTag] = useState<string | null>(null);

  const handleCopyTag = async (tag: string) => {
    try {
      await navigator.clipboard.writeText(tag);
      setCopiedTag(tag);
      toast.success(`Disalin: ${tag}`);
      setTimeout(() => setCopiedTag(null), 1600);
    } catch {
      toast.info(`Gunakan format ${tag} di dokumen Word Anda`);
    }
  };

  const handleDownloadSample = async () => {
    try {
      const buffer = generateSampleDocxArrayBuffer();
      await downloadRawDocx(buffer, SAMPLE_TEMPLATE_FILENAME);
      toast.success("Contoh file template .docx berhasil diunduh");
    } catch {
      toast.error("Gagal mengunduh contoh template .docx");
    }
  };

  return (
    <Card className="border-indigo-100/90 bg-gradient-to-b from-white to-indigo-50/30">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600/10 text-indigo-600">
            <BookOpen className="h-4 w-4" />
          </div>
          <div>
            <CardTitle className="text-[15px]">
              Panduan Singkat Variabel
            </CardTitle>
            <CardDescription className="text-xs">
              Cara menandai kolom otomatis pada dokumen{" "}
              <code className="font-mono text-[11px] text-slate-700">.docx</code>{" "}
              &amp;{" "}
              <code className="font-mono text-[11px] text-slate-700">.xlsx</code>
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <p className="text-xs leading-relaxed text-slate-600">
          Buka dokumen Word atau sel Excel Anda, lalu tulis placeholder menggunakan kurung kurawal ganda{" "}
          <code className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-indigo-700">
            {"{{nama_variabel}}"}
          </code>
          . Modifile akan memindainya menjadi form secara instan.
        </p>

        <div className="space-y-2">
          {EXAMPLE_TAGS.map((item) => {
            const Icon = item.icon;
            const isCopied = copiedTag === item.tag;
            return (
              <div
                key={item.tag}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white px-3 py-2 shadow-2xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                    <code className="font-mono text-xs font-semibold text-indigo-700">
                      {item.tag}
                    </code>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {item.hint}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleCopyTag(item.tag)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                  title={`Salin ${item.tag}`}
                  aria-label={`Salin ${item.tag}`}
                >
                  {isCopied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            );
          })}
        </div>

        <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/70 p-3 text-[11px] leading-relaxed text-emerald-900">
          <span className="font-semibold">Layout 100% Asli Terjaga:</span> Modifile hanya mengganti teks di dalam kurung kurawal{" "}
          <code className="font-mono font-medium">{"{{...}}"}</code>. Font, kop surat, logo, tabel, margin, dan TTE pada dokumen Anda tidak akan berubah.
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full bg-white"
          onClick={handleDownloadSample}
        >
          <Download className="h-3.5 w-3.5" />
          Unduh Contoh File Template (.docx)
        </Button>
      </CardContent>
    </Card>
  );
}
