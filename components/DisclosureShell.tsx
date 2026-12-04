"use client";

import { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarRange,
  ChevronRight,
  FileBarChart,
  Mail,
  Megaphone,
  type LucideIcon,
} from "lucide-react";

type Section = {
  href: string;
  label: string;
  summary: string;
  description: string;
  icon: LucideIcon;
};

const sections: Section[] = [
  {
    href: "/disclosure/annual-financial-statements",
    label: "Annual Financial Statements",
    summary: "Audited yearly reports",
    description:
      "Audited annual financial statements and reports published by Ridi Power Company Limited.",
    icon: FileBarChart,
  },
  {
    href: "/disclosure/quarterly-financial-statements",
    label: "Quarterly Financial Statements",
    summary: "Unaudited quarterly results",
    description:
      "Quarterly financial results and interim statements published each fiscal quarter.",
    icon: CalendarRange,
  },
  {
    href: "/disclosure/news-and-notice",
    label: "News & Notice",
    summary: "Announcements & notices",
    description:
      "Official news updates, AGM notices and public announcements from Ridi Power Company Limited.",
    icon: Megaphone,
  },
];

export default function DisclosureShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const active =
    sections.find((section) => pathname.startsWith(section.href)) ?? sections[0];
  const ActiveIcon = active.icon;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pt-20">
      {/* Banner */}
      <section className="relative overflow-hidden bg-sky-950">
        <Image
          src="/ridi-khola-hydro.jpg"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-linear-to-r from-sky-950 via-sky-950/85 to-sky-900/40" />

        <div className="relative max-w-7xl mx-auto px-6 lg:px-8 py-14 md:py-20">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-xs font-semibold text-cyan-200/80 mb-6"
          >
            <Link href="/home" className="hover:text-white transition-colors">
              Home
            </Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <span>Disclosure</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-white">{active.label}</span>
          </nav>

          <div className="flex items-start gap-4 md:gap-5">
            <div className="hidden sm:flex w-14 h-14 md:w-16 md:h-16 shrink-0 rounded-2xl bg-cyan-500/15 ring-1 ring-cyan-400/30 items-center justify-center text-cyan-300">
              <ActiveIcon className="w-7 h-7 md:w-8 md:h-8" strokeWidth={1.5} />
            </div>
            <div>
              <h1 className="text-3xl md:text-5xl font-black tracking-tight text-white mb-3">
                {active.label}
              </h1>
              <p className="text-sm md:text-base text-slate-300 leading-relaxed max-w-2xl">
                {active.description}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Mobile section tabs */}
      <div className="lg:hidden sticky top-20 z-30 bg-white border-b border-slate-200">
        <div className="flex gap-2 overflow-x-auto px-6 py-3 [scrollbar-width:none]">
          {sections.map((section) => {
            const isActive = section.href === active.href;
            return (
              <Link
                key={section.href}
                href={section.href}
                aria-current={isActive ? "page" : undefined}
                className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                  isActive
                    ? "bg-sky-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                <section.icon className="w-3.5 h-3.5" strokeWidth={2} />
                {section.label}
              </Link>
            );
          })}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 lg:px-8 py-10 lg:py-14 grid lg:grid-cols-[280px_minmax(0,1fr)] gap-8 lg:gap-10">
        {/* Desktop sidebar */}
        <aside className="hidden lg:block">
          <div className="sticky top-28 space-y-6">
            <nav
              aria-label="Disclosure sections"
              className="rounded-2xl bg-white shadow-sm border border-slate-200/70 p-2"
            >
              <p className="px-3 pt-2 pb-3 text-[11px] font-bold uppercase tracking-widest text-slate-400">
                Disclosure
              </p>
              <ul className="space-y-1">
                {sections.map((section) => {
                  const isActive = section.href === active.href;
                  return (
                    <li key={section.href}>
                      <Link
                        href={section.href}
                        aria-current={isActive ? "page" : undefined}
                        className={`group flex items-center gap-3 rounded-xl px-3 py-3 transition-colors ${
                          isActive
                            ? "bg-sky-900 text-white"
                            : "text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <span
                          className={`w-9 h-9 shrink-0 rounded-lg flex items-center justify-center ${
                            isActive
                              ? "bg-white/10 text-cyan-300"
                              : "bg-cyan-50 text-cyan-600 group-hover:bg-cyan-100"
                          }`}
                        >
                          <section.icon className="w-4.5 h-4.5" strokeWidth={2} />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-bold leading-tight">
                            {section.label}
                          </span>
                          <span
                            className={`block text-[11px] mt-0.5 ${
                              isActive ? "text-cyan-200/80" : "text-slate-400"
                            }`}
                          >
                            {section.summary}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="rounded-2xl bg-linear-to-br from-cyan-600 to-sky-800 p-5 text-white shadow-sm">
              <Mail className="w-5 h-5 text-cyan-200 mb-3" strokeWidth={2} />
              <p className="text-sm font-bold mb-1">Shareholder queries?</p>
              <p className="text-xs text-cyan-100/90 leading-relaxed mb-4">
                Can&apos;t find a document or have a question about a
                disclosure? Get in touch with us.
              </p>
              <Link
                href="/contact"
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 px-3 py-2 text-xs font-bold transition-colors"
              >
                Contact us
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </aside>

        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
