"use client";

import Link from "next/link";
import { useEffect, type ReactNode, type SelectHTMLAttributes } from "react";
import { FiChevronDown, FiChevronRight, FiExternalLink, FiInfo, FiMessageCircle, FiRefreshCw } from "react-icons/fi";
import ConfigurationFeedback, { AssistanceDetails } from "../configuration/ConfigurationFeedback";
import { useResourceAssistance } from "../configuration/ResourceAssistance";

export function NetworkSelect(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <div className="network-select"><select {...props} /><FiChevronDown aria-hidden="true" /></div>;
}

export function NetworkHeading({ title, description, breadcrumb, refreshing, onRefresh, creation = true, refreshLabel = "Refresh network data", actions, breadcrumbTrail }: {
  title: ReactNode; description: string; breadcrumb: string; refreshing: boolean; onRefresh: () => void; creation?: boolean; refreshLabel?: string; actions?: ReactNode; breadcrumbTrail?: ReactNode;
}) {
  return <>
    <nav className="vpc-breadcrumb network-breadcrumb" aria-label="Breadcrumb">
      <Link href="/VPC-lite">VPC-lite</Link><FiChevronRight />
      {breadcrumbTrail ?? <>{creation && breadcrumb !== "Create VPC" && <><Link href="/VPC-lite/create">Create VPC</Link><FiChevronRight /></>}<span aria-current="page">{breadcrumb}</span></>}
    </nav>
    <div className="vpc-heading network-heading">
      <div><h1>{title}</h1><p>{description}</p></div>
      <div className="vpc-actions">
        <button type="button" className="vpc-button vpc-refresh" aria-label={refreshLabel} title={refreshLabel} disabled={refreshing} onClick={onRefresh}><FiRefreshCw className={refreshing ? "spinning" : undefined} /></button>
        <Link className="vpc-button" href="/dashboard?panel=incidents">AI Troubleshoot <FiExternalLink aria-hidden="true" /></Link>
        {actions}
      </div>
    </div>
  </>;
}

export function NetworkInfo({ title, children, tone = "info" }: { title?: string; children: ReactNode; tone?: "info" | "error" | "success" }) {
  return <div className={`network-info ${tone}`} role={tone === "error" ? "alert" : undefined}>
    <FiInfo aria-hidden="true" /><div>{title && <strong>{title}</strong>}<div>{children}</div></div>
  </div>;
}

export function NetworkField({ id, label, hint, error, required, children, resourceId, onApply }: {
  id: string; label: string; hint?: string; error?: string; required?: boolean; children: ReactNode; resourceId?: string; onApply?: (value: string) => void | boolean;
}) {
  return <div className="network-field">
    <label htmlFor={id}>{label}{required && <span className="network-required"> *</span>}</label>
    {hint && <small id={`${id}-hint`}>{hint}</small>}
    <ConfigurationFeedback id={id} label={label} hint={hint} error={error} resourceId={resourceId} onApply={onApply}>{children}</ConfigurationFeedback>
  </div>;
}

export function NetworkSummary({ rows, title = "Ringkasan konfigurasi" }: { rows: [string, ReactNode][]; title?: string }) {
  return <section className="network-summary">
    <h3>{title}</h3><p>Tinjau kembali konfigurasi dan resource yang dipilih.</p>
    <dl>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  </section>;
}

const help = [
  "Subnet mana yang cocok?",
  "Apa perbedaan public dan private subnet?",
  "Kenapa workload saya tidak bisa akses internet?",
];

export function NetworkHelp() {
  const context = useResourceAssistance();
  const activeId = context?.active?.id;
  const activeLabel = context?.active?.label;
  useEffect(() => {
    if (activeId && window.matchMedia("(max-width: 1150px)").matches) {
      document.getElementById("network-configuration-assistant")?.scrollIntoView({ block: "start" });
      document.getElementById("network-configuration-assistant-title")?.focus({ preventScroll: true });
    }
  }, [activeId, activeLabel]);
  return <aside id="network-configuration-assistant" className="network-help network-form-card" aria-label="Panduan konfigurasi">
    <h2 id="network-configuration-assistant-title" tabIndex={-1}>AI Assistant <span className="vpc-beta">Beta</span></h2>
    {context && <AssistanceDetails field={context.active} />}
    <div className="network-help-body"><strong>Butuh bantuan membuat jaringan?</strong><p>Panduan VPC, subnet, routing, dan troubleshooting.</p>
      {help.map((question) => <div key={question}>
        <button type="button" aria-expanded={context?.active?.id === "question" && context.active.label === question} aria-controls="network-configuration-assistant" disabled={!context} onClick={() => context?.open({ id: "question", label: question, value: question })}><FiMessageCircle /><span>{question}</span><FiChevronRight /></button>
      </div>)}
    </div>
  </aside>;
}
