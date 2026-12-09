import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "TransitComfort", template: "%s | TransitComfort" },
  description: "Context-aware fuzzy modeling of passenger discomfort on trains.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      {/* Browser extensions (e.g. ColorZilla) add attributes to <body> before React hydrates. */}
      <body suppressHydrationWarning className="flex min-h-full flex-col bg-slate-50 text-slate-900">
        <header className="border-b border-slate-200 bg-white">
          <nav className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
            <Link href="/" className="font-semibold">
              🚆 TransitComfort
            </Link>
            <Link href="/researcher" className="text-sm text-slate-600 hover:text-teal-700">
              Researcher view
            </Link>
          </nav>
        </header>
        <div className="flex-1">{children}</div>
        <footer className="py-6 text-center text-xs text-slate-500">
          Sanika Deore &amp; Hira Aziz · University of Fribourg
        </footer>
      </body>
    </html>
  );
}
