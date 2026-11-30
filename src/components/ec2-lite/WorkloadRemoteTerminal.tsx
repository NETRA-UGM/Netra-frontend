"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { FiPlay, FiSquare, FiTerminal, FiTrash2 } from "react-icons/fi";
import type { Workload } from "@/lib/dashboard";

type TerminalLine = { text: string; kind?: "command" | "muted" | "accent" | "error" };

export default function WorkloadRemoteTerminal({ workload, onExit }: { workload: Workload; onExit: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const controller = useRef<AbortController | null>(null);
  const inFlight = useRef(false);
  const [running, setRunning] = useState(false);
  const [command, setCommand] = useState("ping 1.1.1.1");
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  const [lines, setLines] = useState<TerminalLine[]>([
    { text: "NETRA Remote Terminal" },
    { text: "Workload: " + workload.name + (workload.ip ? " (" + workload.ip + ")" : "") },
    { text: "Terminal uji koneksi: perintah dijalankan sungguhan di workload, hanya perintah jaringan yang diizinkan.", kind: "muted" },
    { text: 'Ketik "help" untuk daftar perintah.', kind: "muted" },
    { text: "" },
  ]);
  const prompt = "PS [" + workload.name + "]>";

  useEffect(() => {
    input.current?.focus({ preventScroll: true });
    return () => { controller.current?.abort(); };
  }, []);
  useEffect(() => { if (viewport.current) viewport.current.scrollTop = viewport.current.scrollHeight; }, [lines]);

  function append(next: TerminalLine[]) { setLines((previous) => [...previous, ...next].slice(-400)); }
  function finish() {
    controller.current = null;
    inFlight.current = false;
    setRunning(false);
    input.current?.focus({ preventScroll: true });
  }
  function stop() {
    if (!inFlight.current) return;
    controller.current?.abort();
    append([{ text: "^C" }, { text: "[tampilan berhenti menunggu, perintah tetap selesai di server]", kind: "muted" }, { text: "" }]);
    finish();
  }
  function clear() { setLines([]); input.current?.focus({ preventScroll: true }); }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = command.trim();
    if (!value || inFlight.current) return;
    setCommand("");
    setHistory((previous) => [...previous, value].slice(-30));
    setHistoryIndex(null);
    const normalized = value.toLowerCase();
    if (["clear", "cls", "clear-host"].includes(normalized)) { clear(); return; }
    if (normalized === "exit") { onExit(); return; }
    append([{ text: value, kind: "command" }]);
    const abort = new AbortController();
    controller.current = abort;
    inFlight.current = true;
    setRunning(true);
    try {
      const response = await fetch("/api/console/workloads/" + encodeURIComponent(workload.id) + "/terminal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command: value }),
        signal: abort.signal,
      });
      const data = await response.json().catch(() => ({}));
      if (abort.signal.aborted) return;
      if (!response.ok || typeof data.output !== "string") {
        append([{ text: typeof data.error === "string" ? data.error : "Perintah belum dapat dijalankan.", kind: "error" }, { text: "" }]);
      } else {
        append(data.output.replace(/\n+$/, "").split("\n").map((text: string) => ({ text })));
        append(data.exit_code === 0 ? [{ text: "" }] : [{ text: "[exit " + data.exit_code + "]", kind: "error" }, { text: "" }]);
      }
    } catch {
      if (!abort.signal.aborted) append([{ text: "Koneksi terputus. Coba lagi.", kind: "error" }, { text: "" }]);
    } finally {
      if (controller.current === abort) finish();
    }
  }

  return <section className="ec2-powershell" aria-labelledby="powershell-terminal-title" aria-describedby="remote-terminal-description" onKeyDown={(event) => {
    if (event.ctrlKey && event.key.toLowerCase() === "c" && inFlight.current) { event.preventDefault(); stop(); }
    if (event.ctrlKey && event.key.toLowerCase() === "l") { event.preventDefault(); clear(); }
  }}>
    <header className="ec2-powershell-titlebar"><div><FiTerminal /><h2 id="powershell-terminal-title">Terminal</h2></div><div>{running && <button type="button" onClick={stop}><FiSquare /> Stop</button>}<button type="button" onClick={clear}><FiTrash2 /> Clear</button></div></header>
    <div ref={viewport} className="ec2-powershell-viewport">
      <div className="ec2-powershell-output" role="log" aria-label="Terminal output" aria-live="polite" aria-relevant="additions">{lines.map((line, index) => <div key={index} className={line.kind ? "terminal-" + line.kind : undefined}>{line.kind === "command" ? <><span className="terminal-prompt">{prompt} </span><span>{line.text}</span></> : line.text || "\u00a0"}</div>)}</div>
      <form className="ec2-powershell-command" onSubmit={submit}><label className="sr-only" htmlFor="remote-terminal-command">Terminal command</label><span className="terminal-prompt">{prompt}</span><input ref={input} id="remote-terminal-command" value={command} maxLength={200} readOnly={running} autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="Type a command..." onChange={(event) => setCommand(event.target.value)} onKeyDown={(event) => {
        if (running || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
        event.preventDefault();
        const index = Math.max(0, Math.min(history.length, (historyIndex ?? history.length) + (event.key === "ArrowUp" ? -1 : 1)));
        setHistoryIndex(index); setCommand(history[index] ?? "");
      }} /><button type="submit" disabled={running || !command.trim()} aria-label="Run command"><FiPlay /><span>Run</span></button></form>
    </div>
    <div className="ec2-powershell-suggestions"><span>Coba:</span>{["ping 1.1.1.1", "nslookup example.com", "curl https://example.com", "ip route", "help"].map((example) => <button key={example} type="button" disabled={running} onClick={() => { setCommand(example); input.current?.focus({ preventScroll: true }); }}>{example}</button>)}</div>
    <footer id="remote-terminal-description" className="ec2-powershell-footer">Hanya uji koneksi: ping, nslookup, curl, ip addr, ip route. Tanpa shell, tanpa instal aplikasi.</footer>
  </section>;
}
