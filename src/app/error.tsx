// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
"use client";

import Link from "next/link";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="empty" style={{ maxWidth: 560, margin: "40px auto" }} role="alert">
      <h1>Something went wrong</h1>
      <p>The page failed to load. Your progress is stored safely in the local database. Try again, or check the terminal running the server for details.</p>
      {error.digest && <p className="tiny faint mono" style={{ marginTop: 8 }}>ref: {error.digest}</p>}
      <div className="row gap-2" style={{ marginTop: 14 }}>
        <button className="btn btn-primary" onClick={reset}>Try again</button>
        <Link className="btn" href="/">Dashboard</Link>
      </div>
    </div>
  );
}
