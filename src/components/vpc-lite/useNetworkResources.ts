"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { FieldErrors, Vpc, NetworkSubnet, RouteTable, Gateway, NetworkAcl, NetworkCollection } from "@/lib/network-contract";

export class NetworkRequestError extends Error {
  constructor(message: string, public status: number, public fields: FieldErrors = {}, public uncertain = false) {
    super(message);
  }
}

export async function networkRequest<T>(path: string, method = "GET", payload?: unknown, signal?: AbortSignal, namespace: "network" | "console" = "network"): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/${namespace}/${path}`, {
      method,
      cache: "no-store",
      signal,
      ...(payload === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new NetworkRequestError(method === "GET" ? "Data jaringan belum dapat dimuat." : "Koneksi terputus. Perbarui data sebelum mengulangi perubahan.", 0, {}, method !== "GET");
  }
  if (response.status === 204) return undefined as T;
  let body;
  try { body = await response.json(); } catch {
    throw new NetworkRequestError("Respons layanan tidak valid. Perbarui data sebelum mencoba lagi.", response.status, {}, method !== "GET");
  }
  if (!response.ok) throw new NetworkRequestError(body.error ?? "Permintaan belum dapat diproses.", response.status, body.fields, body.uncertain);
  return body as T;
}

export function useNetworkList<T>(path: string | null, refreshKey = 0) {
  const router = useRouter();
  const controller = useRef<AbortController | null>(null);
  const [state, setState] = useState<{ path: string | null; refreshKey: number; rows: T[]; loading: boolean; error: string }>({ path: null, refreshKey: -1, rows: [], loading: true, error: "" });
  const reload = useCallback(async () => {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    if (!path) { setState({ path, refreshKey, rows: [], loading: false, error: "" }); return; }
    setState((previous) => ({ path, refreshKey, rows: previous.path === path ? previous.rows : [], loading: true, error: "" }));
    try {
      const rows = await networkRequest<T[]>(path, "GET", undefined, request.signal);
      if (!Array.isArray(rows)) throw new Error("Format data jaringan tidak valid.");
      if (!request.signal.aborted) setState({ path, refreshKey, rows, loading: false, error: "" });
    } catch (error) {
      if (request.signal.aborted) return;
      if (error instanceof NetworkRequestError && error.status === 401) router.replace("/login");
      setState({ path, refreshKey, rows: [], loading: false, error: error instanceof Error ? error.message : "Data belum dapat dimuat." });
    }
  }, [path, router, refreshKey]);
  useEffect(() => {
    const timer = window.setTimeout(() => void reload(), 0);
    return () => { window.clearTimeout(timer); controller.current?.abort(); };
  }, [reload]);
  return {
    rows: state.path === path && state.refreshKey === refreshKey ? state.rows : [],
    loading: state.path !== path || state.refreshKey !== refreshKey || state.loading,
    error: state.path === path && state.refreshKey === refreshKey ? state.error : "",
    reload,
  };
}

export function useNetworkResources(options?: { collection?: NetworkCollection; vpcId?: string }) {
  const collection = options?.collection;
  const vpcId = options?.vpcId;
  const scope = vpcId ? `?vpc_id=${encodeURIComponent(vpcId)}` : "";
  const vpcs = useNetworkList<Vpc>(vpcId ? null : "vpcs");
  const subnets = useNetworkList<NetworkSubnet>(!collection || ["subnets", "route-tables", "nacls"].includes(collection) ? `subnets${scope}` : null);
  const tables = useNetworkList<RouteTable>(!collection || collection === "route-tables" ? `route-tables${scope}` : null);
  const gateways = useNetworkList<Gateway>(!collection || collection === "internet-gateways" ? "internet-gateways" : null);
  const nacls = useNetworkList<NetworkAcl>(!collection || collection === "nacls" ? `nacls${scope}` : null);
  const reloadVpcs = vpcs.reload;
  const reloadSubnets = subnets.reload;
  const reloadTables = tables.reload;
  const reloadGateways = gateways.reload;
  const reloadNacls = nacls.reload;
  const reload = useCallback(() => Promise.all([reloadVpcs(), reloadSubnets(), reloadTables(), reloadGateways(), reloadNacls()]), [reloadVpcs, reloadSubnets, reloadTables, reloadGateways, reloadNacls]);
  return { vpcs, subnets, tables, gateways, nacls, reload, loading: vpcs.loading || subnets.loading || tables.loading || gateways.loading || nacls.loading };
}

export type NetworkResourcesData = ReturnType<typeof useNetworkResources>;
