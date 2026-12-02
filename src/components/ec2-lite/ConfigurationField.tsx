"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import type { ConfigurationField as Field, ConfigurationIssue } from "@/lib/configuration-assistance";

export default function ConfigurationField({ id, field, label, issue, expanded, onOpen, children }: {
  id: string; field: Field; label: ReactNode; issue?: ConfigurationIssue; expanded: boolean;
  onOpen: (field: Field) => void; children: ReactNode;
}) {
  return <div className="ec2-field">
    <label htmlFor={id}>{label}</label>
    <div className={`ec2-configuration-control ${issue ? "has-issue" : ""}`} onClick={(event) => {
      if (issue && event.target instanceof Element && event.target.closest("input, select, .ec2-readonly")) onOpen(field);
    }}>
      {children}
      {issue && <button type="button" className="ec2-configuration-indicator" aria-label={`Lihat saran: ${issue.title}`} aria-controls="configuration-assistant" aria-expanded={expanded} onClick={() => onOpen(field)}>
        <Image src="/ec2-lite/assistance/error.svg" alt="" width={16} height={16} unoptimized />
      </button>}
    </div>
    {issue && <div className="configuration-field-notice"><span id={`${id}-error`} className="ec2-field-error" role="status">{issue.title}</span><button type="button" className="configuration-show-advice" aria-controls="configuration-assistant" aria-expanded={expanded} onClick={() => onOpen(field)}>Lihat saran AI</button></div>}
  </div>;
}
