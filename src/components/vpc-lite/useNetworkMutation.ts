"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { FieldErrors } from "@/lib/network-contract";
import { networkRequest, NetworkRequestError } from "./useNetworkResources";

export function useNetworkMutation() {
  const router = useRouter();
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<FieldErrors>({});
  const [notice, setNotice] = useState("");
  const [uncertain, setUncertain] = useState(false);
  function clear() { setError(""); setFields({}); setNotice(""); }
  function invalid(errors: FieldErrors) { setFields(errors); setError("Periksa field yang ditandai."); setNotice(""); }
  function revalidate(errors: FieldErrors, touched: string[] = []) {
    setFields((previous) => Object.fromEntries([...new Set([...Object.keys(previous), ...touched])].filter((key) => errors[key]).map((key) => [key, errors[key]])));
    if (!Object.values(errors).some(Boolean)) setError((previous) => previous === "Periksa field yang ditandai." ? "" : previous);
  }
  async function run<T>(path: string, method: string, payload: unknown, success: string, onSuccess: (value: T) => void | Promise<void>, namespace: "network" | "console" = "network") {
    if (lock.current || uncertain) return;
    lock.current = true;
    setPending(true);
    clear();
    try {
      const value = await networkRequest<T>(path, method, payload, undefined, namespace);
      await onSuccess(value);
      setNotice(success);
      return true;
    } catch (cause) {
      if (cause instanceof NetworkRequestError) {
        if (cause.status === 401) router.replace("/login");
        setFields(cause.fields);
        setUncertain(cause.uncertain);
      }
      setError(cause instanceof Error ? cause.message : "Perubahan belum dapat disimpan.");
      return false;
    } finally { lock.current = false; setPending(false); }
  }
  function reviewed() { setUncertain(false); clear(); }
  return { pending, error, fields, notice, uncertain, run, clear, invalid, revalidate, reviewed };
}

export type NetworkMutation = ReturnType<typeof useNetworkMutation>;
