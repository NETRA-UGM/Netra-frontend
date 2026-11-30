"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { ConfigurationIssue } from "@/lib/configuration-assistance";

export function useConfigurationAssistance(vpcId: string, subnetId: string) {
  const router = useRouter();
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; issues: ConfigurationIssue[]; error: string } | null>(null);
  const key = `${vpcId}:${subnetId}:${revision}`;
  useEffect(() => {
    if (!vpcId) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const query = new URLSearchParams({ vpc_id: vpcId });
        if (subnetId) query.set("subnet_id", subnetId);
        const response = await fetch(`/api/console/configuration-assistance?${query}`, { cache: "no-store", signal: controller.signal });
        if (response.status === 401) { router.replace("/login"); return; }
        const value = await response.json();
        if (!response.ok || !Array.isArray(value.issues)) throw new Error(value.error || "Saran AI belum dapat dimuat.");
        if (!controller.signal.aborted) setResult({ key, issues: value.issues, error: "" });
      } catch (cause) {
        if (!controller.signal.aborted) setResult({ key, issues: [], error: cause instanceof Error ? cause.message : "Saran AI belum dapat dimuat." });
      }
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [vpcId, subnetId, key, router]);
  return {
    issues: vpcId && result?.key === key ? result.issues : [],
    error: vpcId && result?.key === key ? result.error : "",
    loading: !!vpcId && result?.key !== key,
    reload: () => setRevision((value) => value + 1),
  };
}
