"use client";

import Link from "next/link";
import { useState, type ReactNode, type SelectHTMLAttributes } from "react";
import { FiChevronDown, FiChevronRight, FiExternalLink, FiInfo, FiMessageCircle, FiRefreshCw } from "react-icons/fi";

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

export function NetworkField({ id, label, hint, error, required, children }: {
  id: string; label: string; hint?: string; error?: string; required?: boolean; children: ReactNode;
}) {
  return <div className="network-field">
    <label htmlFor={id}>{label}{required && <span className="network-required"> *</span>}</label>
    {hint && <small id={`${id}-hint`}>{hint}</small>}
    {children}
    {error && <span className="network-field-error" id={`${id}-error`} role="alert">{error}</span>}
  </div>;
}

export function NetworkSummary({ rows, title = "Ringkasan konfigurasi" }: { rows: [string, ReactNode][]; title?: string }) {
  return <section className="network-summary">
    <h3>{title}</h3><p>Tinjau kembali konfigurasi dan resource yang dipilih.</p>
    <dl>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  </section>;
}

const help = [
  ["Subnet mana yang cocok?", "Pilih public untuk workload yang membutuhkan jalur ke internet, atau private untuk komunikasi internal. Konektivitas tetap mengikuti route table, internet gateway, dan aturan NACL yang tersedia."],
  ["Apa perbedaan public dan private subnet?", "Tipe public/private dicatat saat subnet dibuat. Periksa route table dan NACL milik subnet sebelum menghubungkan workload. NAT Gateway belum tersedia pada layanan saat ini."],
  ["Kenapa workload saya tidak bisa akses internet?", "Periksa VPC dan subnet workload, status internet gateway, route dengan target igw, dan aturan inbound/outbound NACL. Gunakan AI Troubleshoot untuk melihat insiden yang tercatat."],
];

export function NetworkHelp() {
  const [active, setActive] = useState<number | null>(null);
  return <aside className="network-help network-form-card" aria-label="Panduan konfigurasi">
    <h2>Panduan konfigurasi <span className="vpc-beta">NETRA</span></h2>
    <div className="network-help-body"><strong>Butuh bantuan membuat jaringan?</strong><p>Panduan VPC, subnet, routing, dan troubleshooting.</p>
      {help.map(([question, answer], i) => <div key={question}>
        <button type="button" aria-expanded={active === i} onClick={() => setActive(active === i ? null : i)}><FiMessageCircle /><span>{question}</span><FiChevronRight /></button>
        {active === i && <p className="network-help-answer">{answer}</p>}
      </div>)}
    </div>
  </aside>;
}
