"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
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
  const correctionRequest = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => { correctionRequest.current?.abort(); }, [payload]);
  const requestCorrection = useCallback(async () => {
    correctionRequest.current?.abort();
    const controller = new AbortController();
    correctionRequest.current = controller;
    try {
      const response = await fetch("/api/console/configuration-advice?correct=1", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: payload,
        cache: "no-store", signal: controller.signal,
      });
      if (response.status === 401) { router.replace("/login"); throw new Error("Silakan login kembali."); }
      const result = await response.json();
      if (controller.signal.aborted) return null;
      if (!response.ok || result.source !== "qwen" || typeof result.advice?.explanation !== "string") throw new Error(result.error || "Koreksi AI belum dapat dimuat. Coba lagi.");
      return result.advice as AiAdvice;
    } catch (cause) {
      if (controller.signal.aborted) return null;
      throw cause;
    } finally {
      if (correctionRequest.current === controller) correctionRequest.current = null;
    }
  }, [payload, router]);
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
    requestCorrection,
    reload: () => setRevision((previous) => previous + 1),
  };
}
