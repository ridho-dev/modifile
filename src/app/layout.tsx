import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { Toaster } from "sonner";
import { AppShell } from "@/components/layout/app-shell";
import { TooltipProvider } from "@/components/ui/tooltip";
import { TemplatesProvider } from "@/context/templates-context";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Modifile — Otomatisasi & Modifikasi Surat Template Word (.docx)",
  description:
    "Aplikasi web modern untuk mendeteksi dan mengganti tag variabel {{...}} pada file Word (.docx) secara murni tanpa mengubah font, kop surat, TTE, maupun tata letak asli.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="font-sans antialiased">
        <TooltipProvider delayDuration={200}>
          <TemplatesProvider>
            <AppShell>{children}</AppShell>
          </TemplatesProvider>
        </TooltipProvider>
        <Toaster
          position="top-right"
          richColors
          closeButton
          toastOptions={{
            classNames: {
              toast: "font-sans rounded-xl border border-slate-200 shadow-lg",
            },
          }}
        />
      </body>
    </html>
  );
}
