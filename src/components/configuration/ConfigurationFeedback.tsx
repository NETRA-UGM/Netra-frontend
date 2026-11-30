"use client";

import Image from "next/image";
import { Children, cloneElement, isValidElement, useEffect, useId, useState, type ReactElement, type ReactNode } from "react";
import { FiX } from "react-icons/fi";
import { fieldIncidents } from "@/lib/configuration-guidance";
import { useResourceAssistance, type AssistanceField } from "./ResourceAssistance";
import { useAiConfigurationAdvice } from "./useAiConfigurationAdvice";
import AiAdviceContent from "./AiAdviceContent";

export function AssistanceDetails({ field, onClose, id }: {
  field?: AssistanceField | null; onClose?: () => void; id?: string;
}) {
  const context = useResourceAssistance();
  const analysis = useAiConfigurationAdvice(field, context?.scope, field?.id === "question" ? field.label : undefined);
  return <section id={id} className="configuration-feedback" aria-label={`Bantuan konfigurasi${field ? `: ${field.label}` : ""}`}>
    <div className="configuration-feedback-heading"><h3>{field ? field.id === "question" ? field.label : `Periksa ${field.label}` : "Bantuan konfigurasi"}</h3>{onClose && <button type="button" aria-label="Tutup saran field" onClick={onClose}><FiX /></button>}</div>
    <AiAdviceContent advice={analysis.advice} loading={analysis.loading} error={analysis.error} onRefresh={analysis.reload} />
  </section>;
}

export default function ConfigurationFeedback({ id, label, error, hint, resourceId, children }: AssistanceField & { resourceId?: string; children: ReactNode }) {
  const context = useResourceAssistance();
  const input = Children.toArray(children).find((child) => isValidElement<{ id?: string }>(child) && child.props.id === id) as ReactElement<{ value?: string | number }> | undefined;
  const value = input?.props.value === undefined ? "" : String(input.props.value);
  const issues = fieldIncidents(id, context?.assistance.issues ?? [], resourceId);
  const message = error || issues[0]?.message;
  const invalid = !!message;
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const sync = context?.sync;
  const forget = context?.forget;
  useEffect(() => { sync?.({ id, label, error: message, hint, value }); }, [sync, id, label, message, hint, value]);
  useEffect(() => () => forget?.(id), [forget, id]);
  const open = () => {
    if (context?.sidebar) context.open({ id, label, error: message, hint, value });
    else setExpanded(true);
  };
  const isOpen = context?.sidebar ? context.visible && context.active?.id === id : expanded;
  const control = Children.map(children, (child) => {
    if (!isValidElement(child)) return child;
    const element = child as ReactElement<{ id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean }>;
    if (element.props.id !== id) return child;
    const otherDescriptions = (element.props["aria-describedby"] ?? "").split(/\s+/).filter((value) => value !== `${id}-hint` && value !== `${id}-error`);
    const describedBy = [...new Set([...otherDescriptions, hint ? `${id}-hint` : "", invalid ? `${id}-error` : ""].filter(Boolean))].join(" ");
    return cloneElement(element, { "aria-invalid": invalid, "aria-describedby": describedBy || undefined });
  });
  return <>
    <div className="configuration-control" data-invalid={invalid} onClick={(event) => {
      if (invalid && event.target instanceof Element && event.target.closest("input, select")) open();
    }}>
      {control}
      {invalid && <button type="button" className="configuration-error-indicator" aria-label={`Lihat saran: ${label}`} aria-expanded={isOpen} aria-controls={context?.sidebar ? "network-configuration-assistant" : detailsId} onClick={open}>
        <Image src="/ec2-lite/assistance/error.svg" alt="" width={16} height={16} unoptimized />
      </button>}
    </div>
    {invalid && <span className="configuration-error-text" id={`${id}-error`} role="status">{error || issues[0]?.title}</span>}
    {!context?.sidebar && expanded && <AssistanceDetails id={detailsId} field={{ id, label, error: message, hint, value }} onClose={() => setExpanded(false)} />}
  </>;
}
