"use client";

import { useEffect, useRef, useState } from "react";
import { FiX } from "react-icons/fi";
import type { Workload } from "@/lib/dashboard";
import { type FieldErrors, type NetworkSubnet } from "@/lib/network-contract";
import { workloadAddressErrors } from "@/lib/configuration-guidance";
import { ResourceAssistanceProvider } from "../configuration/ResourceAssistance";
import { scopeWorkloadConnections, type NetworkRowResource } from "@/lib/network-actions";
import { NetworkField, NetworkInfo, NetworkSelect } from "./NetworkUI";
import { useNetworkList } from "./useNetworkResources";
import type { NetworkMutation } from "./useNetworkMutation";

export default function NetworkWorkloadDialog({ kind, resource, mutation, onClose, onSaved }: {
  kind: "attach" | "detach"; resource: NetworkRowResource; mutation: NetworkMutation; onClose: () => void; onSaved: () => Promise<unknown>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const vpcId = resource.collection === "vpcs" ? resource.id : resource.vpcId;
  const subnets = useNetworkList<NetworkSubnet>(`subnets${vpcId ? `?vpc_id=${encodeURIComponent(vpcId)}` : ""}`);
  const workloads = useNetworkList<Workload>("workloads");
  const scoped = scopeWorkloadConnections(resource, subnets.rows, workloads.rows);
  const candidates = kind === "attach" ? scoped.attachable : scoped.detachable;
  const [workloadId, setWorkloadId] = useState("");
  const [subnetId, setSubnetId] = useState("");
  const [ip, setIp] = useState("");
  const chosenWorkload = candidates.find((row) => row.id === workloadId);
  const chosenSubnet = scoped.subnets.find((row) => row.id === (kind === "detach" ? chosenWorkload?.subnet_id : subnetId || (scoped.subnets.length === 1 ? scoped.subnets[0].id : "")));
  const loading = subnets.loading || workloads.loading;
  const error = subnets.error || workloads.error;
  const busy = mutation.pending || mutation.uncertain;
  const label = kind === "attach" ? "Attach" : "Detach";
  function connectionErrors(nextWorkload: Workload | undefined, nextSubnet: NetworkSubnet | undefined, nextIp = ip) {
    const fields: FieldErrors = {};
    if (!nextWorkload) fields.workload = "Pilih workload yang tersedia.";
    if (!nextSubnet) fields.subnet = "Pilih subnet yang terkait resource ini.";
    if (kind === "attach") {
      const addressErrors = workloadAddressErrors(nextSubnet, nextIp, workloads.rows);
      if (addressErrors.ip) fields.ip = addressErrors.ip;
    }
    return fields;
  }
  async function refresh() { await Promise.all([subnets.reload(), workloads.reload()]); }
  useEffect(() => { ref.current?.showModal(); }, []);

  return <ResourceAssistanceProvider scope={{ vpcId, subnetId: chosenSubnet?.id, draft: { action: kind, workloadId, ip } }}><dialog ref={ref} className="console-dialog network-workload-dialog" aria-labelledby="network-workload-title" aria-describedby="network-workload-description" onCancel={(event) => { event.preventDefault(); if (!mutation.pending) onClose(); }}>
    <div className="dialog-heading"><h2 id="network-workload-title">{label} workload</h2><button type="button" className="icon-button" aria-label="Close workload action" disabled={mutation.pending} onClick={onClose}><FiX /></button></div>
    <form noValidate onSubmit={async (event) => {
      event.preventDefault();
      if (busy || loading || error) return;
      const fields = connectionErrors(chosenWorkload, chosenSubnet);
      if (Object.keys(fields).length) { mutation.invalid(fields); return; }
      await mutation.run(`workloads/${chosenWorkload!.id}/${kind}`, "POST", kind === "attach" ? { subnet_id: chosenSubnet!.id, ...(ip.trim() ? { ip: ip.trim() } : {}) } : undefined, `Workload ${chosenWorkload!.name} berhasil ${kind === "attach" ? "dihubungkan ke" : "dilepas dari"} subnet ${chosenSubnet!.name}.`, async () => { await onSaved(); onClose(); }, "console");
    }}>
      <div className="dialog-body">
        <p id="network-workload-description">{kind === "attach" ? "Hubungkan workload yang belum terhubung ke subnet terkait resource ini." : "Lepaskan workload dari subnet terkait resource ini. Koneksi jaringan workload akan terputus."}</p>
        <p className="network-muted">Resource: <strong>{resource.name}</strong></p>
        {loading && <p role="status">Memuat workload dan subnet…</p>}
        {error && <NetworkInfo tone="error">{error} <button type="button" className="network-text-link" onClick={() => void refresh()}>Coba lagi</button></NetworkInfo>}
        {!loading && !error && <>
          {!scoped.subnets.length && <NetworkInfo>Belum ada subnet terkait resource ini. Buat subnet pada VPC terlebih dahulu.</NetworkInfo>}
          {!candidates.length && <NetworkInfo>{kind === "attach" ? "Tidak ada workload yang belum terhubung. Buat workload atau detach koneksi lamanya terlebih dahulu." : "Belum ada workload yang terhubung ke subnet terkait resource ini."}</NetworkInfo>}
        </>}
        <NetworkField id="network-action-workload" label="Workload" required error={mutation.fields.workload}><NetworkSelect id="network-action-workload" value={chosenWorkload?.id ?? ""} disabled={busy || loading || !!error || !candidates.length} aria-invalid={!!mutation.fields.workload} aria-describedby={mutation.fields.workload ? "network-action-workload-error" : undefined} onChange={(event) => { const next = candidates.find((row) => row.id === event.target.value); const nextSubnet = kind === "detach" ? scoped.subnets.find((row) => row.id === next?.subnet_id) : chosenSubnet; mutation.revalidate(connectionErrors(next, nextSubnet), ["workload"]); setWorkloadId(event.target.value); }}><option value="">Select a workload</option>{candidates.map((row) => <option key={row.id} value={row.id}>{row.name} — {row.ip ?? "No IP"} ({row.id})</option>)}</NetworkSelect></NetworkField>
        {kind === "attach" ? <>
          <NetworkField id="network-action-subnet" label="Subnet" required resourceId={chosenSubnet?.id} error={mutation.fields.subnet}><NetworkSelect id="network-action-subnet" value={chosenSubnet?.id ?? ""} disabled={busy || loading || !!error || scoped.subnets.length <= 1} aria-invalid={!!mutation.fields.subnet} aria-describedby={mutation.fields.subnet ? "network-action-subnet-error" : undefined} onChange={(event) => { mutation.revalidate(connectionErrors(chosenWorkload, scoped.subnets.find((row) => row.id === event.target.value)), ["subnet"]); setSubnetId(event.target.value); }}><option value="">Select a subnet</option>{scoped.subnets.map((row) => <option key={row.id} value={row.id}>{row.name} ({row.cidr})</option>)}</NetworkSelect></NetworkField>
          <NetworkField onApply={(value) => { setIp(value); mutation.revalidate(connectionErrors(chosenWorkload, chosenSubnet, value), ["ip"]); }} id="network-action-ip" label="Private IPv4 address (optional)" error={mutation.fields.ip} hint="Kosongkan agar NETRA menentukan alamat IP."><input id="network-action-ip" placeholder="e.g. 10.0.1.10" value={ip} disabled={busy || loading || !!error} aria-invalid={!!mutation.fields.ip} aria-describedby={mutation.fields.ip ? "network-action-ip-error" : "network-action-ip-hint"} onChange={(event) => { mutation.revalidate(connectionErrors(chosenWorkload, chosenSubnet, event.target.value), ["ip"]); setIp(event.target.value); }} /></NetworkField>
        </> : chosenSubnet && <p className="network-workload-subnet">Subnet: <strong>{chosenSubnet.name}</strong> ({chosenSubnet.cidr})</p>}
        {mutation.error && <p className="network-field-error" role="alert">{mutation.error}</p>}
        {mutation.uncertain && <NetworkInfo title="Periksa hasil perubahan"><button type="button" className="network-button" disabled={loading} onClick={() => void refresh()}>Perbarui data</button><button type="button" className="network-button" disabled={loading} onClick={mutation.reviewed}>Saya sudah memeriksa hasil perubahan</button></NetworkInfo>}
      </div>
      <div className="dialog-actions"><button type="button" className="network-button" disabled={mutation.pending} onClick={onClose}>Cancel</button><button type="submit" className="network-button primary" disabled={busy || loading || !!error || !scoped.subnets.length || !candidates.length}>{mutation.pending ? "Memproses…" : `${label} workload`}</button></div>
    </form>
  </dialog></ResourceAssistanceProvider>;
}
