// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { getLibrary } from "@/lib/content/loader";
import { toPublicQuestion } from "@/lib/grading";
import { getSettings, questProgressView, statusMap } from "@/lib/progress";
import { Workspace } from "@/components/workspace/Workspace";
import type { PublicQuest } from "@/components/workspace/types";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return { title: getLibrary().questById.get(id)?.title ?? "Quest" };
}

export default async function Play({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const lib = getLibrary();
  const q = lib.questById.get(id);
  if (!q) notFound();
  const statuses = statusMap(lib);
  if (statuses.get(q.id) === "locked") {
    return (
      <div className="content" style={{ maxWidth: 640 }}>
        <div className="card empty">
          <Lock size={28} aria-hidden />
          <h1>This quest is locked</h1>
          <p>Complete its prerequisites first, or enable “Unlock all quests” in Settings.</p>
          <p style={{ marginTop: 12 }}><Link className="btn" href={`/quests/${q.id}`}>View prerequisites</Link></p>
        </div>
      </div>
    );
  }
  const path = lib.paths.find((p) => p.id === q.pathId)!;
  const nextInPath = path.quests[q.index + 1];
  // Only public data crosses to the browser: answers, checks and explanations stay on the server.
  const pub: PublicQuest = {
    id: q.id,
    title: q.title,
    summary: q.summary,
    pathId: q.pathId,
    pathTitle: q.pathTitle,
    difficulty: q.difficulty,
    type: q.type,
    minutes: q.minutes,
    xp: q.xp,
    lesson: q.lesson,
    example: q.example,
    objectives: q.objectives,
    artifacts: q.artifacts,
    topology: q.topology,
    starterCode: q.starterCode,
    hasLab: !!q.lab,
    chatbot: q.chatbot && { name: q.chatbot.name, greeting: q.chatbot.greeting, document: q.chatbot.document },
    questions: q.questions.map(toPublicQuestion),
    nextQuest: nextInPath ? { id: nextInPath.id, title: nextInPath.title } : null,
    references: q.references,
  };
  return <Workspace quest={pub} initial={questProgressView(q.id)} dockerEnabled={getSettings().dockerSandbox} />;
}
