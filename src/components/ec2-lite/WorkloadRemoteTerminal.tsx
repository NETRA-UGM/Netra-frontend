"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { FiPlay, FiSquare, FiTerminal, FiTrash2 } from "react-icons/fi";
import type { Workload } from "@/lib/dashboard";

type TerminalLine = { text: string; kind?: "command" | "muted" | "accent" | "error" };

export default function WorkloadRemoteTerminal({ workload, onExit }: { workload: Workload; onExit: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const inFlight = useRef(false);
  const [running, setRunning] = useState(false);
  const [command, setCommand] = useState("ping 1.1.1.1");
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  const [lines, setLines] = useState<TerminalLine[]>([
    { text: "NETRA Remote Terminal" },
    { text: "Workload: " + workload.name },
    { text: "Mode preview - perintah dan output di terminal ini hanya simulasi.", kind: "muted" },
    { text: 'Ketik "help" untuk melihat perintah contoh.', kind: "muted" },
    { text: "" },
  ]);
  const prompt = "PS [" + workload.name + "]>";

  useEffect(() => {
    input.current?.focus({ preventScroll: true });
    return () => { timers.current.forEach(clearTimeout); };
  }, []);
  useEffect(() => { if (viewport.current) viewport.current.scrollTop = viewport.current.scrollHeight; }, [lines]);

  function append(next: TerminalLine[]) { setLines((previous) => [...previous, ...next].slice(-240)); }
  function cancel() {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    inFlight.current = false;
    setRunning(false);
  }
  function stop() {
    if (!inFlight.current) return;
    cancel();
    append([{ text: "^C" }, { text: "[simulasi dihentikan]", kind: "muted" }, { text: "" }]);
    input.current?.focus({ preventScroll: true });
  }
  function clear() { cancel(); setLines([]); input.current?.focus({ preventScroll: true }); }
  function submit(event: FormEvent<HTMLFormElement>) {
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
    if (["help", "get-help"].includes(normalized)) {
      append([
        { text: "Perintah preview yang tersedia:", kind: "accent" },
        { text: "  ping [-n 1..4] <host>  Tampilkan contoh hasil ping" },
        { text: "  cls / clear           Bersihkan terminal" },
        { text: "  help                  Tampilkan bantuan" },
        { text: "  exit                  Kembali ke detail workload" },
        { text: "  Ctrl+C / Ctrl+L       Hentikan simulasi / bersihkan terminal", kind: "muted" },
        { text: "" },
      ]);
      return;
    }
    const ping = /^ping\s+(?:-(?:n|c)\s+([1-4])\s+)?([a-zA-Z0-9][a-zA-Z0-9.-]{0,252})$/i.exec(value);
    if (!ping) {
      append([{ text: 'Perintah preview tidak tersedia. Coba "ping 1.1.1.1" atau "help".', kind: "error" }, { text: "" }]);
      return;
    }
    const count = Number(ping[1] ?? 4), target = ping[2];
    const address = /^\d+\.\d+\.\d+\.\d+$/.test(target) ? target : "203.0.113.10";
    const times = [12, 13, 11, 12].slice(0, count);
    append([{ text: "[SIMULASI] Hasil contoh berikut bukan pemeriksaan koneksi workload.", kind: "muted" }, { text: "" }, { text: "Pinging " + target + " [" + address + "] with 32 bytes of data:" }]);
    inFlight.current = true;
    setRunning(true);
    times.forEach((time, index) => {
      timers.current.push(setTimeout(() => append([{ text: "Reply from " + address + ": bytes=32 time=" + time + "ms TTL=56" }]), (index + 1) * 400));
    });
    timers.current.push(setTimeout(() => {
      append([
        { text: "" }, { text: "Ping statistics for " + address + " (simulasi):" },
        { text: "    Packets: Sent = " + count + ", Received = " + count + ", Lost = 0 (0% loss)," },
        { text: "Approximate round trip times in milli-seconds:" },
        { text: "    Minimum = " + Math.min(...times) + "ms, Maximum = " + Math.max(...times) + "ms, Average = " + Math.round(times.reduce((total, time) => total + time, 0) / count) + "ms" },
        { text: "" },
      ]);
      cancel();
      input.current?.focus({ preventScroll: true });
    }, (count + 1) * 400));
  }

  return <section className="ec2-powershell" aria-labelledby="powershell-terminal-title" aria-describedby="remote-terminal-description" onKeyDown={(event) => {
    if (event.ctrlKey && event.key.toLowerCase() === "c" && inFlight.current) { event.preventDefault(); stop(); }
    if (event.ctrlKey && event.key.toLowerCase() === "l") { event.preventDefault(); clear(); }
  }}>
    <header className="ec2-powershell-titlebar"><div><FiTerminal /><h2 id="powershell-terminal-title">Terminal</h2><span className="ec2-powershell-preview">Preview</span></div><div>{running && <button type="button" onClick={stop}><FiSquare /> Stop</button>}<button type="button" onClick={clear}><FiTrash2 /> Clear</button></div></header>
    <div ref={viewport} className="ec2-powershell-viewport">
      <div className="ec2-powershell-output" role="log" aria-label="Terminal simulation output" aria-live="polite" aria-relevant="additions">{lines.map((line, index) => <div key={index} className={line.kind ? "terminal-" + line.kind : undefined}>{line.kind === "command" ? <><span className="terminal-prompt">{prompt} </span><span>{line.text}</span></> : line.text || "\u00a0"}</div>)}</div>
      <form className="ec2-powershell-command" onSubmit={submit}><label className="sr-only" htmlFor="remote-terminal-command">Terminal command (simulation)</label><span className="terminal-prompt">{prompt}</span><input ref={input} id="remote-terminal-command" value={command} maxLength={256} readOnly={running} autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="Type a command..." onChange={(event) => setCommand(event.target.value)} onKeyDown={(event) => {
        if (running || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
        event.preventDefault();
        const index = Math.max(0, Math.min(history.length, (historyIndex ?? history.length) + (event.key === "ArrowUp" ? -1 : 1)));
        setHistoryIndex(index); setCommand(history[index] ?? "");
      }} /><button type="submit" disabled={running || !command.trim()} aria-label="Run command preview"><FiPlay /><span>Run</span></button></form>
    </div>
    <div className="ec2-powershell-suggestions"><span>Coba:</span>{["ping 1.1.1.1", "ping google.com", "help"].map((example) => <button key={example} type="button" disabled={running} onClick={() => { setCommand(example); input.current?.focus({ preventScroll: true }); }}>{example}</button>)}</div>
    <footer id="remote-terminal-description" className="ec2-powershell-footer">Mode simulasi · Tampilan saja, tanpa koneksi remote atau ping sungguhan.</footer>
  </section>;
}
