"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Workload, Vpc, Subnet, Gateway } from "@/lib/dashboard";

export type Ec2Data = {
  workloads: Workload[];
  vpcs: Vpc[];
  subnets: Subnet[];
  "internet-gateways": Gateway[];
};
const initial: Ec2Data = {
  workloads: [],
  vpcs: [],
  subnets: [],
  "internet-gateways": [],
};
const resourceNames = [
  "workloads",
  "vpcs",
  "subnets",
  "internet-gateways",
] as const;

export function useEc2Resources() {
  const router = useRouter();
  const [data, setData] = useState<Ec2Data>(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const entries = await Promise.all(
        resourceNames.map(async (resource) => {
          const response = await fetch(`/api/console/${resource}`, {
            cache: "no-store",
            signal: controller.signal,
          });
          if (response.status === 401) router.replace("/login");
          if (!response.ok)
            throw new Error("Data belum dapat dimuat. Coba lagi.");
          const rows: unknown = await response.json();
          if (!Array.isArray(rows)) throw new Error("Data belum dapat dimuat.");
          return [resource, rows];
        }),
      );
      if (!controller.signal.aborted) {
        setError("");
        setData(Object.fromEntries(entries) as Ec2Data);
      }
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(
          cause instanceof Error ? cause.message : "Data belum dapat dimuat.",
        );
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [router]);
  useEffect(() => {
    const initialLoad = window.setTimeout(() => void load(), 0);
    return () => {
      window.clearTimeout(initialLoad);
      request.current?.abort();
    };
  }, [load]);
  function reload() {
    setLoading(true);
    setError("");
    return load();
  }
  return { data, loading, error, reload };
}
