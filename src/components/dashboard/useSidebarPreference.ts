"use client";

import { useSyncExternalStore } from "react";

const storageKey = "netra.sidebar.expanded";
const preferenceEvent = "netra:sidebar-preference";
let memoryPreference: boolean | undefined;

function getPreference() {
  if (memoryPreference !== undefined) return memoryPreference;
  try {
    const stored = window.localStorage.getItem(storageKey);
    if (stored === "true") return true;
    if (stored === "false") return false;
  } catch { /* Keep navigation working when browser storage is unavailable. */ }
  return memoryPreference;
}

function subscribe(onChange: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key !== storageKey && event.key !== null) return;
    memoryPreference = event.newValue === "true" ? true : event.newValue === "false" ? false : undefined;
    onChange();
  }
  window.addEventListener(preferenceEvent, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(preferenceEvent, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

function setPreference(expanded: boolean) {
  memoryPreference = expanded;
  try { window.localStorage.setItem(storageKey, String(expanded)); } catch { /* Use the in-memory preference for this session. */ }
  window.dispatchEvent(new Event(preferenceEvent));
}

function serverPreference(): undefined { return undefined; }

export function useSidebarPreference() {
  const preference = useSyncExternalStore(subscribe, getPreference, serverPreference);
  return [preference, setPreference] as const;
}
