"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { AiAdvice, AiAdviceField } from "@/lib/ai-advice";
import type { AssistanceScope } from "@/lib/configuration-guidance";

export function useAiConfigurationAdvice(field: AiAdviceField | null | undefined, scope: AssistanceScope = {}, question?: string) {
  const router = useRouter();
  const [revision, setRevision] = useState(0);
  const payload = JSON.stringify({ field: field ?? undefined, question, scope: {
    vpcId: scope.vpcId, subnetId: scope.subnetId, resourceType: scope.resourceType, resourceId: scope.resourceId, draft: scope.draft,
  } });
  const key = `${payload}:${revision}`;
  const [state, setState] = useState<{ key: string; advice: AiAdvice | null; error: string } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/console/configuration-advice${revision ? "?refresh=1" : ""}`, {
          method: "POST", headers: { "Content-Type": "application/json" }, body: payload,
          cache: "no-store", signal: controller.signal,
        });
        if (response.status === 401) { router.replace("/login"); return; }
        const result = await response.json();
        if (!response.ok || result.source !== "qwen" || typeof result.advice?.explanation !== "string" || !Array.isArray(result.advice?.suggestions)) throw new Error(result.error || "Saran AI belum dapat dimuat.");
        if (!controller.signal.aborted) setState({ key, advice: result.advice, error: "" });
      } catch (cause) {
        if (!controller.signal.aborted) setState({ key, advice: null, error: cause instanceof Error ? cause.message : "Saran AI belum dapat dimuat." });
      }
    }, 850);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [key, payload, revision, router]);
  return {
    advice: state?.key === key ? state.advice : null,
    error: state?.key === key ? state.error : "",
    loading: state?.key !== key,
    reload: () => setRevision((previous) => previous + 1),
  };
}
