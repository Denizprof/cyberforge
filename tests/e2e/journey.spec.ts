// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const PORT = 3100;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "cyberforge-e2e-"));
let server: ChildProcess | null = null;

async function startServer() {
  const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  server = spawn(process.execPath, [nextBin, "start", "-p", String(PORT)], {
    env: { ...process.env, CYBERFORGE_DATA_DIR: dataDir },
    stdio: "ignore",
  });
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(`http://localhost:${PORT}/api/settings`);
      if (r.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("server did not start");
}

async function stopServer() {
  if (!server) return;
  const s = server;
  server = null;
  await new Promise<void>((resolve) => {
    s.once("exit", () => resolve());
    s.kill();
  });
}

async function xp(page: Page) {
  await page.goto("/");
  return Number((await page.getByTestId("xp-total").innerText()).replace(/[^0-9]/g, ""));
}

test.afterAll(async () => {
  await stopServer();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test("complete learning journey with persistence across restart", async ({ page }) => {
  await startServer();

  // 1-2. Start the app: first run goes to onboarding, then the dashboard.
  await page.goto("/");
  await expect(page).toHaveURL(/onboarding/);
  await page.getByTestId("onboarding-start").click();
  await expect(page).toHaveURL(/\/quests\/.+\/play/);
  await page.goto("/");
  await expect(page.getByTestId("xp-total")).toHaveText("0 XP");

  // 3. Browse learning paths.
  await page.getByRole("link", { name: "Learning Paths" }).click();
  await page.getByTestId("path-linux").click();
  await expect(page.getByRole("heading", { name: "Linux Fundamentals" })).toBeVisible();

  // 4-5. Open a beginner quest and read the lesson.
  await page.locator("a.quest-row[href='/quests/linux-first-steps']").click();
  await page.getByTestId("start-quest").click();
  await expect(page.getByTestId("lesson")).toContainText("The filesystem tree");

  // 6. Practical exercise in the simulated terminal + command task.
  const term = page.getByTestId("terminal-input");
  await term.fill("pwd");
  await term.press("Enter");
  await expect(page.getByTestId("terminal-output")).toContainText("/home/student");
  await page.getByTestId("submit-q1").click();
  await expect(page.getByTestId("question-q1")).toContainText("Solved");

  // 7. Incorrect answer, then 8. hint, then correct answer.
  const q2 = page.getByTestId("question-q2");
  await q2.getByRole("textbox").fill(".hidden");
  await page.getByTestId("submit-q2").click();
  await expect(q2).toContainText("Not quite");
  await page.getByTestId("hint-q2").click();
  await expect(q2).toContainText("Hint 1");
  await q2.getByRole("textbox").fill(".secret_note");
  await page.getByTestId("submit-q2").click();
  await expect(q2).toContainText("Solved");

  // 9. Complete the rest of the quest.
  await page.getByTestId("question-q3").getByRole("textbox").fill("anvil");
  await page.getByTestId("submit-q3").click();
  await expect(page.getByTestId("question-q3")).toContainText("Solved");
  await term.fill("cd /var/log");
  await term.press("Enter");
  await page.getByTestId("submit-q4").click();
  await expect(page.getByTestId("question-q4")).toContainText("Solved");
  await page.getByTestId("question-q5").getByText("cd ..", { exact: true }).click();
  await page.getByTestId("submit-q5").click();
  await page.getByTestId("question-q6").getByText("The current user's home directory").click();
  await page.getByTestId("submit-q6").click();
  await expect(page.getByTestId("quest-complete")).toBeVisible();

  // 10. XP and progress updated.
  const earned = await xp(page);
  expect(earned).toBeGreaterThan(50);
  await expect(page.getByTestId("completed-count")).toHaveText("1");

  // 11. Restart the application.
  await stopServer();
  await startServer();

  // 12. Progress persists.
  expect(await xp(page)).toBe(earned);
  await expect(page.getByTestId("completed-count")).toHaveText("1");
  await page.goto("/quests/linux-first-steps/play");
  await expect(page.getByTestId("quest-complete")).toBeVisible();
  await expect(page.getByTestId("terminal-output")).toContainText("cd /var/log");
});
