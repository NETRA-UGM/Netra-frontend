"use client";

import { FiRefreshCw } from "react-icons/fi";
import type { AiAdvice } from "@/lib/ai-advice";

export default function AiAdviceContent({ advice, loading, error, onRefresh }: {
  advice: AiAdvice | null; loading: boolean; error: string; onRefresh: () => void;
}) {
  return <>
    <div className="configuration-ai-result" aria-live="polite" aria-busy={loading}>
      {loading && <p role="status">AI sedang menganalisis konfigurasi ini…</p>}
      {error && <p role="alert" className="configuration-error-text">{error}</p>}
      {advice && <article className="configuration-diagnosis">
        <span>Saran AI · Qwen</span><h4>{advice.title}</h4><p>{advice.explanation}</p>
        {!!advice.suggestions.length && <ol>{advice.suggestions.map((suggestion, index) => <li key={index}>{suggestion}</li>)}</ol>}
      </article>}
    </div>
    <button type="button" className="configuration-refresh" disabled={loading} onClick={onRefresh}><FiRefreshCw /> {error ? "Coba lagi" : "Perbarui saran AI"}</button>
  </>;
}
