"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useConfigurationAssistance } from "./useConfigurationAssistance";
import { scopeAssistanceIssues, type AssistanceScope } from "@/lib/configuration-guidance";

export type AssistanceField = { id: string; label: string; error?: string; hint?: string; value?: string; disabled?: boolean; onApply?: (value: string, previousValue: string) => boolean };
type Context = {
  scope: AssistanceScope;
  active: AssistanceField | null;
  sidebar: boolean;
  visible: boolean;
  assistance: ReturnType<typeof useConfigurationAssistance>;
  open: (field: AssistanceField) => void;
  sync: (field: AssistanceField) => void;
  forget: (id: string) => void;
  setResource: (scope: AssistanceScope | null) => void;
};
const ResourceAssistanceContext = createContext<Context | null>(null);

export function ResourceAssistanceProvider({ scope, onOpen, visible = false, children }: {
  scope: AssistanceScope; onOpen?: () => void; visible?: boolean; children: ReactNode;
}) {
  const [resource, setResource] = useState<AssistanceScope | null>(null);
  const current = resource?.vpcId === scope.vpcId ? { ...scope, ...resource } : scope;
  const key = `${current.vpcId}:${current.subnetId}:${current.resourceType}:${current.resourceId}`;
  const [selection, setSelection] = useState<{ key: string; field: AssistanceField } | null>(null);
  const response = useConfigurationAssistance(current.vpcId ?? "", current.subnetId ?? "");
  const assistance = { ...response, issues: scopeAssistanceIssues(response.issues, current) };
  const active = selection?.key === key ? selection.field : null;
  const open = useCallback((field: AssistanceField) => {
    setSelection({ key, field });
    onOpen?.();
  }, [key, onOpen]);
  const sync = useCallback((field: AssistanceField) => {
    setSelection((previous) => {
      if (previous?.key !== key) return field.error && field.onApply && !field.disabled ? { key, field } : previous;
      return previous.field.id === field.id && (previous.field.error !== field.error || previous.field.label !== field.label || previous.field.hint !== field.hint || previous.field.value !== field.value || previous.field.disabled !== field.disabled || !!previous.field.onApply !== !!field.onApply) ? { key, field } : previous;
    });
  }, [key]);
  const forget = useCallback((id: string) => {
    setSelection((previous) => previous?.key === key && previous.field.id === id ? null : previous);
  }, [key]);
  return <ResourceAssistanceContext.Provider value={{ scope: current, active, sidebar: !!onOpen, visible, assistance, open, sync, forget, setResource }}>{children}</ResourceAssistanceContext.Provider>;
}

export function useResourceAssistance() { return useContext(ResourceAssistanceContext); }

export function useAssistanceResource(scope: AssistanceScope) {
  const setResource = useResourceAssistance()?.setResource;
  const { vpcId, subnetId, resourceType, resourceId } = scope;
  const draft = JSON.stringify(scope.draft ?? {});
  useEffect(() => {
    if (!setResource) return;
    setResource({ vpcId, subnetId, resourceType, resourceId, draft: JSON.parse(draft) });
    return () => setResource(null);
  }, [setResource, vpcId, subnetId, resourceType, resourceId, draft]);
}
