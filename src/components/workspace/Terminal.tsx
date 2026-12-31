// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw, TerminalSquare } from "lucide-react";
import { api, useToast } from "../Toaster";

interface LabInfo {
  title: string;
  description: string;
  hostname: string;
  user: string;
  home: string;
  cwd: string;
  motd: string | null;
  history: { cmd: string; output: string; cwd: string }[];
  files: string[];
}

type Line = { kind: "cmd" | "out" | "err" | "sys"; text: string; cwd?: string };

export function useLab(questId: string) {
  const [info, setInfo] = useState<LabInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = async () => {
    try {
      setInfo(await api<LabInfo>("/api/lab", { action: "info", questId }));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  useEffect(() => {
    if (!questId) return;
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questId]);
  return { info, setInfo, error, refresh };
}

function shortPath(cwd: string, home: string) {
  return cwd === home ? "~" : cwd.startsWith(home + "/") ? "~" + cwd.slice(home.length) : cwd;
}

export function Terminal({ questId, info, onChange }: { questId: string; info: LabInfo; onChange: () => void }) {
  const toast = useToast();
  const [lines, setLines] = useState<Line[]>(() => {
    const init: Line[] = [{ kind: "sys", text: `${info.title} - simulated environment. Type 'help' to list commands.` }];
    if (info.motd) init.push({ kind: "sys", text: info.motd });
    for (const h of info.history) {
      init.push({ kind: "cmd", text: h.cmd, cwd: h.cwd });
      if (h.output) init.push({ kind: "out", text: h.output });
    }
    return init;
  });
  const [cwd, setCwd] = useState(info.cwd);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [hist, setHist] = useState<string[]>(info.history.map((h) => h.cmd));
  const [hIdx, setHIdx] = useState<number | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight });
  }, [lines]);

  const prompt = (dir: string) => (
    <>
      <span className="prompt">{info.user}@{info.hostname}</span>:<span className="path">{shortPath(dir, info.home)}</span>$ </>
  );

  async function run() {
    const cmd = input;
    if (busy) return;
    setInput("");
    setHIdx(null);
    if (!cmd.trim()) {
      setLines((l) => [...l, { kind: "cmd", text: "", cwd }]);
      return;
    }
    setHist((h) => [...h, cmd]);
    setBusy(true);
    try {
      const r = await api<{ output: string; code: number; clear: boolean; cwd: string }>("/api/lab", { action: "exec", questId, command: cmd });
      if (r.clear) setLines([]);
      else setLines((l) => [...l, { kind: "cmd", text: cmd, cwd }, ...(r.output ? [{ kind: r.code === 0 ? "out" : "err", text: r.output } as Line] : [])]);
      setCwd(r.cwd);
      onChange();
    } catch (e) {
      setLines((l) => [...l, { kind: "cmd", text: cmd, cwd }, { kind: "err", text: (e as Error).message }]);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  async function reset() {
    if (!confirm("Reset this lab? The simulated machine returns to its original state and the command history is cleared. Solved tasks stay solved.")) return;
    try {
      const r = await api<LabInfo>("/api/lab", { action: "reset", questId });
      setLines([{ kind: "sys", text: "Lab reset to its initial state." }]);
      setCwd(r.cwd);
      setHist([]);
      onChange();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  return (
    <div className="terminal" onClick={() => inputRef.current?.focus()}>
      <div className="terminal-bar">
        <TerminalSquare size={14} aria-hidden /> {info.user}@{info.hostname}
        <span className="sim" title="Commands are interpreted by CyberForge's simulated shell. Nothing runs on your computer.">Simulated</span>
        <button className="btn btn-ghost btn-sm" onClick={reset} title="Reset lab"><RotateCcw size={13} aria-hidden /> Reset</button>
      </div>
      <div className="terminal-body" ref={bodyRef} role="log" aria-live="polite" aria-label="Terminal output" data-testid="terminal-output">
        {lines.map((l, i) =>
          l.kind === "cmd" ? (
            <div key={i}>{prompt(l.cwd ?? cwd)}{l.text}</div>
          ) : (
            <div key={i} className={l.kind === "err" ? "err" : l.kind === "sys" ? "faint" : undefined} style={l.kind === "sys" ? { color: "#8a96a3" } : undefined}>{l.text}</div>
          ),
        )}
        <form
          className="terminal-input"
          onSubmit={(e) => {
            e.preventDefault();
            run();
          }}
        >
          <span style={{ whiteSpace: "nowrap" }}>{prompt(cwd)}</span>
          <label htmlFor={`term-${questId}`} className="sr-only">Terminal command</label>
          <input
            id={`term-${questId}`}
            ref={inputRef}
            value={input}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            maxLength={1000}
            readOnly={busy}
            data-testid="terminal-input"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp" && hist.length) {
                e.preventDefault();
                const i = hIdx === null ? hist.length - 1 : Math.max(0, hIdx - 1);
                setHIdx(i);
                setInput(hist[i]);
              } else if (e.key === "ArrowDown" && hIdx !== null) {
                e.preventDefault();
                const i = hIdx + 1;
                if (i >= hist.length) {
                  setHIdx(null);
                  setInput("");
                } else {
                  setHIdx(i);
                  setInput(hist[i]);
                }
              } else if (e.key === "l" && e.ctrlKey) {
                e.preventDefault();
                setLines([]);
              }
            }}
          />
        </form>
      </div>
    </div>
  );
}

export type { LabInfo };
