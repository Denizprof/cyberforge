// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import type { PublicQuestion } from "@/lib/grading";

export interface PublicChatbot {
  name: string;
  greeting: string;
  document?: { name: string; content: string };
}

export interface PublicQuest {
  id: string;
  title: string;
  summary: string;
  pathId: string;
  pathTitle: string;
  difficulty: string;
  type: string;
  minutes: number;
  xp: number;
  lesson: string;
  example: string;
  objectives: string[];
  artifacts: { name: string; kind: string; language?: string; content: string }[];
  topology?: { nodes: { id: string; label: string; kind: string; ip?: string }[]; links: [string, string][] };
  starterCode?: string;
  hasLab: boolean;
  chatbot?: PublicChatbot;
  questions: PublicQuestion[];
  nextQuest: { id: string; title: string } | null;
  references: { title: string; url: string }[];
}

export interface QuestionState {
  attempts: number;
  correct: boolean;
  revealed: boolean;
  hints: string[];
  lastAnswer: string | null;
  explanation: string | null;
  solution: string | null;
}

export interface ProgressView {
  status: "started" | "completed" | null;
  timeSpentSec: number;
  questions: Record<string, QuestionState>;
}
