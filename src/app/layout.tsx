// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Shell } from "@/components/Shell";
import { Toaster } from "@/components/Toaster";
import { BRAND } from "@/lib/brand";
import { levelForXp } from "@/lib/grading";
import { getSettings, totalXp } from "@/lib/progress";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: BRAND.name, template: `%s · ${BRAND.name}` },
  description: "A free, fully local cybersecurity learning platform with quests, labs and CTF challenges.",
};

export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#212426" }], width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const settings = getSettings();
  const xp = totalXp();
  return (
    <html lang="en" data-theme={settings.theme === "light" ? "light" : "dark"} suppressHydrationWarning>
      <body>
        <Toaster>
          <Shell level={levelForXp(xp).level} xp={xp} theme={settings.theme} reducedMotion={settings.reducedMotion} termSize={settings.terminalFontSize}>
            {children}
          </Shell>
        </Toaster>
      </body>
    </html>
  );
}
