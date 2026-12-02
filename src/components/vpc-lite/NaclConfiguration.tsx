"use client";

import { useState, type FormEvent } from "react";
import { FiEdit2, FiPlus, FiTrash2 } from "react-icons/fi";
import { validateNetworkInput, type NaclRule, type NaclRuleInput, type NetworkAcl, type NetworkSubnet, type Vpc } from "@/lib/network-contract";
import { NetworkField, NetworkSelect, NetworkInfo, NetworkSummary } from "./NetworkUI";
import { useNetworkList } from "./useNetworkResources";
import type { NetworkMutation } from "./useNetworkMutation";
import { useAssistanceResource } from "../configuration/ResourceAssistance";

const initialRule = { rule_no: "", protocol: "tcp" as NaclRuleInput["protocol"], cidr: "", action: "allow" as NaclRuleInput["action"], port_from: "", port_to: "" };

export default function NaclConfiguration({ vpc, subnets, nacls, unavailable, mutation, initialNaclId, refreshKey }: {
  vpc: Vpc; subnets: NetworkSubnet[]; nacls: NetworkAcl[]; unavailable: boolean; mutation: NetworkMutation; initialNaclId: string; refreshKey: number;
}) {
  const [naclId, setNaclId] = useState(initialNaclId);
  const [direction, setDirection] = useState<"inbound" | "outbound">("inbound");
  const [form, setForm] = useState(initialRule);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const nacl = naclId ? nacls.find((row) => row.id === naclId) : nacls[0];
  const rules = useNetworkList<NaclRule>(nacl ? `nacls/${nacl.id}/rules` : null, refreshKey);
  const subnet = subnets.find((row) => row.id === nacl?.subnet_id);
  const disabled = mutation.pending || mutation.uncertain || unavailable;
  const rows = rules.rows.filter((row) => row.direction === direction).sort((a, b) => a.rule_no - b.rule_no);
  const usesPorts = form.protocol === "tcp" || form.protocol === "udp";
  useAssistanceResource({ vpcId: vpc.id, subnetId: subnet?.id, resourceType: "nacl", resourceId: nacl?.id, draft: { ...form, direction, editingRuleId: editingId } });
  function ruleValidation(next: typeof form) {
    const withPorts = next.protocol === "tcp" || next.protocol === "udp";
    const validation = validateNetworkInput("rule", { ...next, direction, rule_no: next.rule_no === "" ? null : Number(next.rule_no), port_from: withPorts && next.port_from !== "" ? Number(next.port_from) : null, port_to: withPorts && next.port_to !== "" ? Number(next.port_to) : null });
    if (rows.some((row) => row.id !== editingId && row.rule_no === Number(next.rule_no))) validation.errors.rule_no = "Nomor aturan sudah dipakai pada arah ini.";
    return validation;
  }
  function updateForm(next: typeof form) { const touched = Object.keys(next).filter((key) => next[key as keyof typeof next] !== form[key as keyof typeof form]); setForm(next); mutation.revalidate(ruleValidation(next).errors, touched); }
  function resetEditor() { setForm(initialRule); setEditingId(null); setEditorOpen(false); setConfirmId(null); mutation.clear(); }
  function edit(row: NaclRule) {
    setEditingId(row.id); setEditorOpen(true); mutation.clear();
    setForm({ rule_no: String(row.rule_no), protocol: row.protocol as NaclRuleInput["protocol"], cidr: row.cidr, action: row.action as NaclRuleInput["action"], port_from: row.port_from === null ? "" : String(row.port_from), port_to: row.port_to === null ? "" : String(row.port_to) });
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!nacl || disabled || rules.loading || rules.error) return;
    const validation = ruleValidation(form);
    if (Object.keys(validation.errors).length) { mutation.invalid(validation.errors); return; }
    await mutation.run<NaclRule>(`nacls/${nacl.id}/rules${editingId ? `/${editingId}` : ""}`, editingId ? "PUT" : "POST", validation.payload, editingId ? "Aturan NACL berhasil diperbarui." : "Aturan NACL berhasil ditambahkan.", async () => { setForm(initialRule); setEditingId(null); setEditorOpen(false); await rules.reload(); });
  }
  return <div className="network-form-card network-section-body">
    <h2>1. Network ACL Settings</h2>
    <NetworkInfo>Pilih Network ACL yang disediakan backend untuk subnet VPC ini. Nama dapat diubah melalui daftar Network ACLs. Pembuatan dan perubahan asosiasi NACL serta Security Group belum tersedia.</NetworkInfo>
    {!nacls.length ? <p className="network-empty">{unavailable ? "Data NACL belum dapat dimuat." : "Belum ada Network ACL untuk subnet pada VPC ini. Buat subnet atau perbarui data setelah konfigurasi di backend."}</p> : <>
      <NetworkField id="network-acl" label="Network ACL" required resourceId={nacl?.id}>
        <NetworkSelect id="network-acl" value={nacl?.id ?? ""} disabled={disabled} onChange={(event) => { setNaclId(event.target.value); resetEditor(); }}>
          <option value="" disabled>Select a Network ACL</option>
          {nacls.map((row) => <option key={row.id} value={row.id}>{row.name} — {subnets.find((item) => item.id === row.subnet_id)?.name ?? row.subnet_id}</option>)}
        </NetworkSelect>
      </NetworkField>
      <NetworkSummary rows={[["VPC", `${vpc.name} (${vpc.cidr})`], ["NACL", nacl?.name], ["NACL ID", nacl?.id], ["Asosiasi subnet", subnet ? `${subnet.name} (${subnet.cidr})` : nacl?.subnet_id]]} />
      <div className="network-section-heading"><h2>2. Firewall Rules</h2><button type="button" className="network-button" disabled={disabled || !nacl || rules.loading || !!rules.error} onClick={() => { resetEditor(); setEditorOpen(true); }}><FiPlus /> Add Rule</button></div>
      <div className="network-tabs" role="tablist" aria-label="Rule direction">{(["inbound", "outbound"] as const).map((item) => <button type="button" key={item} role="tab" id={`nacl-tab-${item}`} aria-selected={direction === item} aria-controls="nacl-rules-panel" disabled={disabled} onClick={() => { setDirection(item); resetEditor(); }}>{item === "inbound" ? "Inbound Rules" : "Outbound Rules"}</button>)}</div>
      {rules.error && <NetworkInfo tone="error">{rules.error} <button type="button" className="network-text-link" onClick={() => void rules.reload()}>Coba lagi</button></NetworkInfo>}
      <div id="nacl-rules-panel" role="tabpanel" aria-labelledby={`nacl-tab-${direction}`} className="network-table-scroll"><table className="network-table"><thead><tr>{["Rule #", "Protocol", "CIDR", "Port", "Action", "Actions"].map((label) => <th key={label}>{label}</th>)}</tr></thead><tbody>
        {rows.map((row) => <tr key={row.id}><td>{row.rule_no}</td><td>{row.protocol.toUpperCase()}</td><td>{row.cidr}</td><td>{row.port_from === null && row.port_to === null ? "All" : `${row.port_from ?? "—"}–${row.port_to ?? "—"}`}</td><td><span className={`network-rule-badge ${row.action}`}>{row.action}</span></td><td><div className="network-row-actions">
          <button type="button" className="network-text-link" disabled={disabled} aria-label={`Edit rule ${row.rule_no}`} onClick={() => edit(row)}><FiEdit2 /> Edit</button>
          {confirmId === row.id ? <><button type="button" className="network-danger" disabled={disabled} onClick={() => void mutation.run(`nacls/${nacl!.id}/rules/${row.id}`, "DELETE", undefined, "Aturan NACL berhasil dihapus.", async () => { setConfirmId(null); if (editingId === row.id) { setEditorOpen(false); setEditingId(null); } await rules.reload(); })}>Konfirmasi hapus</button><button type="button" disabled={disabled} onClick={() => setConfirmId(null)}>Batal</button></> : <button type="button" className="network-text-link" disabled={disabled} aria-label={`Hapus rule ${row.rule_no}`} onClick={() => setConfirmId(row.id)}><FiTrash2 /> Hapus</button>}
        </div></td></tr>)}
        {!rows.length && <tr><td colSpan={6}>{rules.loading ? "Memuat aturan…" : rules.error ? "Data aturan tidak tersedia." : `Belum ada aturan ${direction} yang dikembalikan layanan.`}</td></tr>}
      </tbody></table></div>
      {editorOpen && <form className="network-inline-form" onSubmit={save} noValidate>
        <h3>{editingId ? "Edit Rule" : "Add Rule"} — {direction}</h3>
        <div className="network-field-grid">
          <NetworkField onApply={(value) => updateForm({ ...form, rule_no: value })} id="rule-number" label="Rule #" required hint="Nomor urut 1–32766." error={mutation.fields.rule_no}><input id="rule-number" type="number" min={1} max={32766} value={form.rule_no} disabled={disabled} aria-invalid={!!mutation.fields.rule_no} onChange={(event) => updateForm({ ...form, rule_no: event.target.value })} /></NetworkField>
          <NetworkField id="rule-protocol" label="Protocol" required error={mutation.fields.protocol}><NetworkSelect id="rule-protocol" value={form.protocol} disabled={disabled} onChange={(event) => updateForm({ ...form, protocol: event.target.value as NaclRuleInput["protocol"] })}>{["tcp", "udp", "icmp", "all"].map((item) => <option key={item} value={item}>{item.toUpperCase()}</option>)}</NetworkSelect></NetworkField>
          <NetworkField onApply={(value) => updateForm({ ...form, cidr: value })} id="rule-cidr" label={direction === "inbound" ? "Source IPv4 CIDR" : "Destination IPv4 CIDR"} required error={mutation.fields.cidr}><input id="rule-cidr" value={form.cidr} placeholder="10.0.0.0/16" disabled={disabled} aria-invalid={!!mutation.fields.cidr} onChange={(event) => updateForm({ ...form, cidr: event.target.value })} /></NetworkField>
          <NetworkField id="rule-action" label="Action" required error={mutation.fields.action}><NetworkSelect id="rule-action" value={form.action} disabled={disabled} onChange={(event) => updateForm({ ...form, action: event.target.value as NaclRuleInput["action"] })}><option value="allow">Allow</option><option value="deny">Deny</option></NetworkSelect></NetworkField>
          <NetworkField onApply={(value) => updateForm({ ...form, port_from: value })} id="rule-port-from" label="Port from" hint="Kosongkan kedua port untuk semua port." error={mutation.fields.port_from}><input id="rule-port-from" type="number" min={0} max={65535} value={usesPorts ? form.port_from : ""} disabled={disabled || !usesPorts} aria-invalid={!!mutation.fields.port_from} onChange={(event) => updateForm({ ...form, port_from: event.target.value })} /></NetworkField>
          <NetworkField onApply={(value) => updateForm({ ...form, port_to: value })} id="rule-port-to" label="Port to" error={mutation.fields.port_to}><input id="rule-port-to" type="number" min={0} max={65535} value={usesPorts ? form.port_to : ""} disabled={disabled || !usesPorts} aria-invalid={!!mutation.fields.port_to} onChange={(event) => updateForm({ ...form, port_to: event.target.value })} /></NetworkField>
        </div>
        <div className="network-form-actions"><button type="button" className="network-button" disabled={disabled} onClick={resetEditor}>Cancel</button><button type="submit" className="network-button primary" disabled={disabled}>{mutation.pending ? "Menyimpan…" : editingId ? "Save Rule" : "Add Rule"}</button></div>
      </form>}
    </>}
    <NetworkInfo title="Stateless Firewall">Aturan inbound dan outbound diperiksa secara terpisah. Periksa juga aturan untuk trafik balasan sebelum menghubungkan workload.</NetworkInfo>
  </div>;
}
