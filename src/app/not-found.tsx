// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="empty" style={{ maxWidth: 560, margin: "40px auto" }}>
      <h1>Page not found</h1>
      <p>The page or quest you are looking for does not exist. It may have been renamed in the content library.</p>
      <div className="row gap-2" style={{ marginTop: 14 }}>
        <Link className="btn btn-primary" href="/">Go to dashboard</Link>
        <Link className="btn" href="/quests">Search quests</Link>
      </div>
    </div>
  );
}
