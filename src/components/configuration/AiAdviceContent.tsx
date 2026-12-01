"use client";

import { useState } from "react";
import { FiRefreshCw } from "react-icons/fi";
import { summarizeAiAdvice, type AiAdvice } from "@/lib/ai-advice";

export default function AiAdviceContent({ advice, loading, error, onRefresh }: {
  advice: AiAdvice | null; loading: boolean; error: string; onRefresh: () => void;
}) {
  const [expandedAdvice, setExpandedAdvice] = useState<AiAdvice | null>(null);
  const summary = advice ? summarizeAiAdvice(advice) : null;
  const expanded = !!advice && expandedAdvice === advice;
  const explanation = advice ? (expanded ? advice.explanation : summary!.explanation) : "";
  const suggestions = advice ? (expanded ? advice.suggestions : summary!.suggestions) : [];

  return <>
    <div className="configuration-ai-result" aria-live="polite" aria-busy={loading}>
      {loading && <p role="status">AI sedang menganalisis konfigurasi ini…</p>}
      {error && <p role="alert" className="configuration-error-text">{error}</p>}
      {advice && <article className="configuration-diagnosis">
        <span>Saran AI · Qwen</span><h4>{advice.title}</h4><p>{explanation}</p>
        {!!suggestions.length && <ol>{suggestions.map((suggestion, index) => <li key={index}>{suggestion}</li>)}</ol>}
        {summary?.truncated && (
          <button
            type="button"
            className="configuration-advice-toggle"
            aria-expanded={expanded}
            onClick={() => setExpandedAdvice(expanded ? null : advice)}
          >
            {expanded ? "Tampilkan ringkas" : "Lihat detail"}
          </button>
        )}
      </article>}
    </div>
    <button type="button" className="configuration-refresh" disabled={loading} onClick={onRefresh}><FiRefreshCw /> {error ? "Coba lagi" : "Perbarui saran AI"}</button>
  </>;
}
