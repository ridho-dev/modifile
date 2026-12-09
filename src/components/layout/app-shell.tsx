"use client";

import React, { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { UploadTemplateModal } from "@/components/templates/upload-template-modal";
import { useTemplates } from "@/context/templates-context";
import { NAV_ITEMS } from "./nav-config";
import { Sidebar } from "./sidebar";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { templates, openUploadModal } = useTemplates();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentNav =
    NAV_ITEMS.find((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
    ) ?? NAV_ITEMS[0];

  const handleGlobalUpload = () => {
    openUploadModal({
      onSuccess: (created) => {
        router.push(`/studio?template=${created.id}`);
      },
    });
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-50 text-slate-900">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onUploadClick={handleGlobalUpload}
        templateCount={templates.length}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Global Header */}
        <header className="flex h-15 shrink-0 items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-5 w-5" />
            </Button>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-semibold text-slate-900 sm:text-[15px]">
                  {currentNav.label}
                </h1>
                <span className="hidden text-slate-300 sm:inline">/</span>
                <p className="hidden truncate text-xs text-slate-500 sm:block">
                  {currentNav.description}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-slate-200/90 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 md:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {pathname.startsWith("/pdf-tools")
                ? "Pemrosesan PDF 100% Lokal"
                : "Word, Excel & PDF"}
            </span>
          </div>
        </header>

        {/* Main Scroll Container */}
        <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
      </div>

      {/* Shared Upload Template Modal */}
      <UploadTemplateModal />
    </div>
  );
}
