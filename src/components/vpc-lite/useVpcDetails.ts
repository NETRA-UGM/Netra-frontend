"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { networkRequest, NetworkRequestError } from "./useNetworkResources";
import type { Vpc } from "@/lib/network-contract";

export function useVpcRecord(id: string) {
  const router = useRouter();
  const controller = useRef<AbortController | null>(null);
  const [state, setState] = useState<{ id: string; vpc: Vpc | null; loading: boolean; error: string; missing: boolean }>({ id: "", vpc: null, loading: true, error: "", missing: false });
  const reload = useCallback(async () => {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setState((previous) => ({ id, vpc: previous.id === id ? previous.vpc : null, loading: true, error: "", missing: false }));
    try {
      const vpc = await networkRequest<Vpc>(`vpcs/${id}`, "GET", undefined, request.signal);
      if (vpc.id !== id) throw new Error("Data VPC tidak cocok dengan resource yang dipilih.");
      if (!request.signal.aborted) setState({ id, vpc, loading: false, error: "", missing: false });
    } catch (cause) {
      if (request.signal.aborted) return;
      if (cause instanceof NetworkRequestError && cause.status === 401) router.replace("/login");
      setState({ id, vpc: null, loading: false, error: cause instanceof Error ? cause.message : "VPC belum dapat dimuat.", missing: cause instanceof NetworkRequestError && cause.status === 404 });
    }
  }, [id, router]);
  useEffect(() => {
    const timer = window.setTimeout(() => void reload(), 0);
    return () => { window.clearTimeout(timer); controller.current?.abort(); };
  }, [reload]);
  return { ...state, loading: state.id !== id || state.loading, vpc: state.id === id ? state.vpc : null, reload };
}

export type NetworkBatch<T> = { rows: Record<string, T[]>; errors: Record<string, string>; loading: boolean };

export function useNetworkBatch<T>(paths: string[], refreshKey: number): NetworkBatch<T> {
  const router = useRouter();
  const pathKey = JSON.stringify(paths);
  const [state, setState] = useState<NetworkBatch<T> & { key: string; version: number }>({ key: "", version: -1, rows: {}, errors: {}, loading: true });
  useEffect(() => {
    const request = new AbortController();
    const currentPaths: string[] = JSON.parse(pathKey);
    const load = async () => {
      setState({ key: pathKey, version: refreshKey, rows: {}, errors: {}, loading: true });
      const result: NetworkBatch<T> = { rows: {}, errors: {}, loading: false };
      let cursor = 0;
      async function worker() {
        while (cursor < currentPaths.length && !request.signal.aborted) {
          const path = currentPaths[cursor++];
          try {
            const rows = await networkRequest<T[]>(path, "GET", undefined, request.signal);
            if (!Array.isArray(rows)) throw new Error("Format data tidak valid.");
            result.rows[path] = rows;
          } catch (cause) {
            if (request.signal.aborted) return;
            if (cause instanceof NetworkRequestError && cause.status === 401) router.replace("/login");
            result.errors[path] = cause instanceof Error ? cause.message : "Data belum dapat dimuat.";
          }
        }
      }
      await Promise.all(Array.from({ length: Math.min(4, currentPaths.length) }, () => worker()));
      if (!request.signal.aborted) setState({ ...result, key: pathKey, version: refreshKey });
    };
    const timer = window.setTimeout(() => void load(), 0);
    return () => { window.clearTimeout(timer); request.abort(); };
  }, [pathKey, refreshKey, router]);
  return state.key === pathKey && state.version === refreshKey ? state : { rows: {}, errors: {}, loading: true };
}
