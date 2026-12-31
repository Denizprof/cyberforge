// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Bookmark, Menu, Search, Settings, X } from "lucide-react";
import { BRAND } from "@/lib/brand";

const NAV = [
  { href: "/", label: "Dashboard" },
  { href: "/paths", label: "Learning Paths" },
  { href: "/quests", label: "Quest Library" },
  { href: "/ctf", label: "CTF Arena" },
  { href: "/progress", label: "Progress" },
  { href: "/glossary", label: "Glossary" },
];

/** An Ethernet socket, the same shape as the ports on the dashboard's patch panel. */
function Mark() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden><rect width="64" height="64" rx="14" fill="#1b7a3e"/><path d="M8 28h11v-3h37v8c-8 0-13 3-14 8v3l6 4v5H20v-5l6-4v-3c-10 0-17-5-18-13z" fill="#fff"/><path d="m24 8 7 5.5-7 5.5" fill="none" stroke="#ffd257" strokeWidth="4.5" strokeLinecap="square"/><path d="M35 17h10v4H35z" fill="#ffd257"/></svg>
  );
}

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(href + "/");
}

export function Shell({ children, level, xp, theme, reducedMotion, termSize }: {
  children: ReactNode; level: number; xp: number; theme: string; reducedMotion: boolean; termSize: number;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const workspace = /^\/quests\/[^/]+\/play/.test(pathname);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const resolved = theme === "system" ? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : theme;
      root.dataset.theme = resolved;
    };
    apply();
    root.dataset.motion = reducedMotion ? "reduced" : "full";
    root.style.setProperty("--term-size", `${termSize}px`);
    if (theme !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: light)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme, reducedMotion, termSize]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) {
        e.preventDefault();
        document.getElementById("global-search")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="shell">
      <a href="#main" className="skip-link">Skip to content</a>
      <header className="site-head" data-open={open} data-wide={workspace}>
        <div className="bar">
          <Link href="/" className="brand"><Mark /> {BRAND.name}</Link>
          <nav className="site-nav" id="site-nav" aria-label="Main">
            {NAV.map((it) => (
              <Link key={it.href} href={it.href} aria-current={isActive(pathname, it.href) ? "page" : undefined}>{it.label}</Link>
            ))}
          </nav>
          <form
            className="search search-box"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              setOpen(false);
              router.push(`/quests?q=${encodeURIComponent(q.trim())}`);
            }}
          >
            <Search size={16} aria-hidden />
            <label htmlFor="global-search" className="sr-only">Search quests and lessons</label>
            <input id="global-search" className="input" placeholder="Search ( / )" value={q} onChange={(e) => setQ(e.target.value)} maxLength={100} />
          </form>
          <Link href="/progress" className="level" title="Your level and XP">
            <strong>Level {level}</strong>
            <span>{xp.toLocaleString("en-US")} XP</span>
          </Link>
          <Link href="/bookmarks" className="icon-link" aria-label="Bookmarks" title="Bookmarks"><Bookmark size={19} aria-hidden /></Link>
          <Link href="/settings" className="icon-link" aria-label="Settings" title="Settings"><Settings size={19} aria-hidden /></Link>
          <button className="btn btn-ghost menu-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="site-nav" aria-label={open ? "Close menu" : "Open menu"}>
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </header>
      <main id="main" className={workspace ? "content wide" : "content"}>{children}</main>
      {!workspace && (
        <footer className="site-foot">
          <div>
            <p>{BRAND.name} runs on this computer. No account, no telemetry.</p>
            <Link href="/manage">Content &amp; Labs</Link>
            <Link href="/settings">Back up your progress</Link>
          </div>
        </footer>
      )}
    </div>
  );
}
