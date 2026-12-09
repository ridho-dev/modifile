"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FileText,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { NAV_ITEMS } from "./nav-config";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onUploadClick: () => void;
  templateCount: number;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onUploadClick,
  templateCount,
}: SidebarProps) {
  const pathname = usePathname();

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseMobile();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const renderContent = (isCollapsed: boolean, isMobile = false) => (
    <div className="flex h-full flex-col bg-white">
      {/* Brand Header */}
      <div
        className={cn(
          "flex h-15 items-center border-b border-slate-200/80 px-3.5",
          isCollapsed ? "justify-center" : "justify-between"
        )}
      >
        <Link
          href="/"
          onClick={isMobile ? onCloseMobile : undefined}
          className="flex items-center gap-2.5 overflow-hidden"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-600/25">
            <FileText className="h-4.5 w-4.5" />
          </div>
          {!isCollapsed && (
            <div className="flex flex-col overflow-hidden">
              <span className="truncate text-[15px] font-bold tracking-tight text-slate-900">
                Modifile
              </span>
              <span className="truncate text-[11px] font-medium text-slate-500">
                Word, Excel &amp; PDF
              </span>
            </div>
          )}
        </Link>

        {isMobile ? (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onCloseMobile}
            aria-label="Tutup menu navigasi"
          >
            <X className="h-4 w-4" />
          </Button>
        ) : !isCollapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={onToggleCollapse}
                aria-label="Kecilkan sidebar"
                className="text-slate-400 hover:text-slate-700"
              >
                <PanelLeftClose className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">Sembunyikan sidebar</TooltipContent>
          </Tooltip>
        ) : null}
      </div>

      {/* Quick Upload Action */}
      <div className={cn("px-3 pt-4 pb-2", isCollapsed && "px-2.5")}>
        {isCollapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="icon"
                className="w-full shadow-sm shadow-indigo-600/20"
                onClick={() => {
                  onUploadClick();
                  if (isMobile) onCloseMobile();
                }}
                aria-label="Upload Template Baru"
              >
                <Plus className="h-4.5 w-4.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">Upload Template Baru</TooltipContent>
          </Tooltip>
        ) : (
          <Button
            className="w-full justify-start gap-2 shadow-sm shadow-indigo-600/20"
            onClick={() => {
              onUploadClick();
              if (isMobile) onCloseMobile();
            }}
          >
            <Plus className="h-4 w-4" />
            <span>Upload Template Baru</span>
          </Button>
        )}
      </div>

      {/* Main Navigation */}
      <nav
        aria-label="Navigasi utama"
        className="flex-1 space-y-1 overflow-y-auto px-2.5 py-2"
      >
        {!isCollapsed && (
          <p className="px-2.5 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Menu Utama
          </p>
        )}

        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);

          const linkEl = (
            <Link
              key={item.id}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              onClick={isMobile ? onCloseMobile : undefined}
              className={cn(
                "group flex items-center gap-3 rounded-lg px-2.5 py-2.5 text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 focus-visible:ring-offset-1",
                isCollapsed && "justify-center px-0",
                isActive
                  ? "bg-indigo-50 text-indigo-700 shadow-[inset_0_0_0_1px_rgba(79,70,229,0.14)]"
                  : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
              )}
            >
              <Icon
                className={cn(
                  "h-4.5 w-4.5 shrink-0 transition-colors",
                  isActive
                    ? "text-indigo-600"
                    : "text-slate-400 group-hover:text-slate-700"
                )}
              />
              {!isCollapsed && (
                <div className="flex flex-1 items-center justify-between overflow-hidden">
                  <span className="truncate">{item.label}</span>
                  {item.id === "dashboard" && templateCount > 0 && (
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                        isActive
                          ? "bg-indigo-100 text-indigo-700"
                          : "bg-slate-100 text-slate-500"
                      )}
                    >
                      {templateCount}
                    </span>
                  )}
                </div>
              )}
            </Link>
          );

          if (isCollapsed) {
            return (
              <Tooltip key={item.id}>
                <TooltipTrigger asChild>{linkEl}</TooltipTrigger>
                <TooltipContent side="right">
                  <div className="font-medium">{item.label}</div>
                  <div className="text-[11px] text-slate-300">
                    {item.description}
                  </div>
                </TooltipContent>
              </Tooltip>
            );
          }

          return linkEl;
        })}
      </nav>

      {/* Footer / Expand Control */}
      <div className="border-t border-slate-200/80 p-3">
        {isCollapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="w-full text-slate-400 hover:text-slate-700"
                onClick={onToggleCollapse}
                aria-label="Perlebar sidebar"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">Perlebar sidebar</TooltipContent>
          </Tooltip>
        ) : (
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/90 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
              <span>Penyimpanan Lokal Aktif</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Seluruh template{" "}
              <code className="font-mono text-[10px] text-slate-700">.docx</code>{" "}
              &amp;{" "}
              <code className="font-mono text-[10px] text-slate-700">.xlsx</code>{" "}
              tersimpan aman di browser via IndexedDB.
            </p>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={cn(
          "no-print hidden h-screen shrink-0 border-r border-slate-200/80 transition-[width] duration-200 ease-out lg:block",
          collapsed ? "w-[70px]" : "w-[252px]"
        )}
      >
        {renderContent(collapsed, false)}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi"
          className="no-print fixed inset-0 z-50 flex lg:hidden"
        >
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[264px] max-w-[85vw] border-r border-slate-200 shadow-xl">
            {renderContent(false, true)}
          </aside>
        </div>
      )}
    </>
  );
}
