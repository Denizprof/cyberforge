// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
/** Branding is configurable without code changes via environment variables. */
export const BRAND = {
  name: process.env.NEXT_PUBLIC_APP_NAME ?? "CyberForge",
};
