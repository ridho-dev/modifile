import {
  LayoutDashboard,
  FilePenLine,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  id: string;
  label: string;
  description: string;
  href: string;
  icon: LucideIcon;
  badge?: string;
}

/**
 * Modular navigation registry.
 * Adding new modules in future iterations (e.g., Riwayat Surat, Mail Merge Massal,
 * Pengaturan Kop Surat) only requires adding an entry here.
 */
export const NAV_ITEMS: NavItem[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    description: "Ringkasan metrik & koleksi template Word",
    href: "/",
    icon: LayoutDashboard,
  },
  {
    id: "studio",
    label: "Studio Surat",
    description: "Deteksi {{variabel}} & ganti teks pada file .docx asli",
    href: "/studio",
    icon: FilePenLine,
  },
];
