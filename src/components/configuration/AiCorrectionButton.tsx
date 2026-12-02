"use client";

import { useEffect, useRef, useState } from "react";
import { FiCheckCircle } from "react-icons/fi";
import type { AiAdvice } from "@/lib/ai-advice";

export default function AiCorrectionButton({ advice, disabled, value, onApply, onRequest }: {
  advice: AiAdvice | null; disabled?: boolean; value: string;
  onApply?: (value: string, previousValue: string) => boolean;
  onRequest: () => Promise<AiAdvice | null>;
}) {
  const [result, setResult] = useState<{ value: string; success: boolean; error?: string } | null>(null);
  const [applying, setApplying] = useState(false);
  const inFlight = useRef(false);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const correction = advice?.correction;
  const applied = result?.success && result.value === value;
  return <div className="configuration-correction">
    <button type="button" className="configuration-ai-apply" disabled={applying || disabled || applied} aria-busy={applying} onClick={async () => {
      if (inFlight.current) return;
      if (!onApply) {
        setResult({ value, success: false, error: "Pilih ‘Lihat saran AI’ pada field yang ditandai agar AI dapat memperbaikinya." });
        return;
      }
      inFlight.current = true;
      setApplying(true);
      setResult(null);
      try {
        const proposal = await onRequest();
        if (!proposal || !mounted.current) return;
        if (proposal.blocker) throw new Error(proposal.blocker.message);
        if (!proposal.correction) throw new Error(`AI belum dapat menerapkan koreksi otomatis. ${proposal.summary?.explanation || proposal.explanation || "Periksa konfigurasi field ini."}`);
        const success = onApply(proposal.correction.value, value);
        setResult({ value: success ? proposal.correction.value : value, success, error: success ? undefined : "Input sudah berubah atau field belum dapat diperbaiki. Klik Bantuan AI untuk memeriksa nilai terbaru." });
      } catch (cause) {
        if (mounted.current) setResult({ value, success: false, error: cause instanceof Error ? cause.message : "Koreksi AI belum dapat dimuat. Coba lagi." });
      } finally {
        inFlight.current = false;
        if (mounted.current) setApplying(false);
      }
    }}>{applied ? <><FiCheckCircle /> Koreksi diterapkan</> : applying ? "AI sedang memperbaiki…" : "Bantuan AI"}</button>
    {correction && <p className="configuration-correction-preview">Nilai yang disarankan: <strong>{correction.value || "(kosong)"}</strong></p>}
    {applied && <p className="configuration-correction-success" role="status">Field sudah diperbaiki. Tinjau konfigurasi sebelum menyimpan.</p>}
    {result?.error && result.value === value && <p className="configuration-error-text" role="alert">{result.error}</p>}
    {!applying && !result && !correction && <p className="configuration-assistance-status">{onApply ? "Klik Bantuan AI untuk memperbaiki konfigurasi secara otomatis." : "Pilih field yang ditandai untuk mendapatkan koreksi AI."}</p>}
  </div>;
}
