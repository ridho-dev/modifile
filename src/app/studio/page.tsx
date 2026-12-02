import React, { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { StudioWorkspace } from "@/components/studio/studio-workspace";

function StudioFallback() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 bg-slate-50">
      <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
      <p className="text-sm font-medium text-slate-600">
        Menyiapkan Studio Surat...
      </p>
    </div>
  );
}

export default function StudioPage() {
  return (
    <Suspense fallback={<StudioFallback />}>
      <StudioWorkspace />
    </Suspense>
  );
}
