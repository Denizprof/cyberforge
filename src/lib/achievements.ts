// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import type { QuestWithPath } from "./content/loader";

export interface AchievementContext {
  completed: QuestWithPath[];
  solvedQuestions: number;
  unassistedCompleted: number;
  pathsCompleted: number;
  xp: number;
  streak: number;
  dailyDone: number;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  test: (c: AchievementContext) => boolean;
}

const countType = (c: AchievementContext, t: string) => c.completed.filter((q) => q.type === t).length;
const countLab = (c: AchievementContext) => c.completed.filter((q) => q.lab).length;

/** Achievement rules are evaluated from real progress data after every correct answer. */
export const ACHIEVEMENTS: Achievement[] = [
  { id: "first-answer", title: "First Byte", description: "Answer your first question correctly.", test: (c) => c.solvedQuestions >= 1 },
  { id: "first-quest", title: "Quest Initiate", description: "Complete your first quest.", test: (c) => c.completed.length >= 1 },
  { id: "quests-5", title: "Getting Warm", description: "Complete 5 quests.", test: (c) => c.completed.length >= 5 },
  { id: "quests-10", title: "Practitioner", description: "Complete 10 quests.", test: (c) => c.completed.length >= 10 },
  { id: "quests-25", title: "Seasoned Operator", description: "Complete 25 quests.", test: (c) => c.completed.length >= 25 },
  { id: "quests-50", title: "Forge Veteran", description: "Complete 50 quests.", test: (c) => c.completed.length >= 50 },
  { id: "quests-100", title: "Centurion", description: "Complete 100 quests.", test: (c) => c.completed.length >= 100 },
  { id: "questions-50", title: "Fifty Answers", description: "Answer 50 questions correctly.", test: (c) => c.solvedQuestions >= 50 },
  { id: "questions-250", title: "Knowledge Base", description: "Answer 250 questions correctly.", test: (c) => c.solvedQuestions >= 250 },
  { id: "path-1", title: "Pathfinder", description: "Complete every quest in a learning path.", test: (c) => c.pathsCompleted >= 1 },
  { id: "path-5", title: "Cartographer", description: "Complete 5 learning paths.", test: (c) => c.pathsCompleted >= 5 },
  { id: "unassisted-1", title: "No Training Wheels", description: "Complete a quest without opening any hint or solution.", test: (c) => c.unassistedCompleted >= 1 },
  { id: "unassisted-10", title: "Self-Reliant", description: "Complete 10 quests without hints or solutions.", test: (c) => c.unassistedCompleted >= 10 },
  { id: "lab-1", title: "Hands on Keyboard", description: "Complete a quest with a terminal lab.", test: (c) => countLab(c) >= 1 },
  { id: "lab-10", title: "Lab Rat", description: "Complete 10 lab quests.", test: (c) => countLab(c) >= 10 },
  { id: "chat-3", title: "Smooth Talker", description: "Complete 3 chatbot quests.", test: (c) => c.completed.filter((q) => q.chatbot).length >= 3 },
  { id: "ctf-1", title: "First Flag", description: "Solve a CTF challenge.", test: (c) => countType(c, "ctf") >= 1 },
  { id: "ctf-10", title: "Flag Collector", description: "Solve 10 CTF challenges.", test: (c) => countType(c, "ctf") >= 10 },
  { id: "investigator-3", title: "Investigator", description: "Complete 3 defensive investigation scenarios.", test: (c) => countType(c, "investigation") >= 3 },
  { id: "advanced-1", title: "Deep End", description: "Complete an advanced quest.", test: (c) => c.completed.some((q) => q.difficulty === "advanced") },
  { id: "xp-1000", title: "Kilobyte", description: "Earn 1,000 XP.", test: (c) => c.xp >= 1000 },
  { id: "xp-5000", title: "Megabyte", description: "Earn 5,000 XP.", test: (c) => c.xp >= 5000 },
  { id: "streak-3", title: "On a Roll", description: "Learn 3 days in a row.", test: (c) => c.streak >= 3 },
  { id: "streak-7", title: "Weekly Habit", description: "Learn 7 days in a row.", test: (c) => c.streak >= 7 },
  { id: "daily-1", title: "Daily Driver", description: "Complete a daily challenge.", test: (c) => c.dailyDone >= 1 },
];
