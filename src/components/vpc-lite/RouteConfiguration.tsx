"use client";

import Link from "next/link";
import { useState } from "react";
import { FiEdit2, FiPlus, FiTrash2 } from "react-icons/fi";
import { validateNetworkInput, type NetworkRoute, type Vpc, type NetworkSubnet, type RouteTable } from "@/lib/network-contract";
import { NetworkField, NetworkSelect, NetworkInfo, NetworkSummary } from "./NetworkUI";
import { useNetworkList } from "./useNetworkResources";
import type { NetworkMutation } from "./useNetworkMutation";
import { useAssistanceResource } from "../configuration/ResourceAssistance";

export default function RouteConfiguration({ vpc, subnets, tables, hasGateway, unavailable, mutation, initialTableId, refreshKey }: {
  vpc: Vpc; subnets: NetworkSubnet[]; tables: RouteTable[]; hasGateway: boolean; unavailable: boolean; mutation: NetworkMutation; initialTableId: string; refreshKey: number;
}) {
  const [tableId, setTableId] = useState(initialTableId);
  const [destination, setDestination] = useState("");
  const [target, setTarget] = useState<"local" | "igw">("local");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const table = tableId ? tables.find((row) => row.id === tableId) : tables[0];
  const routes = useNetworkList<NetworkRoute>(table ? `route-tables/${table.id}/routes` : null, refreshKey);
  const subnet = subnets.find((row) => row.id === table?.subnet_id);
  const disabled = mutation.pending || mutation.uncertain || unavailable;
  useAssistanceResource({ vpcId: vpc.id, subnetId: subnet?.id, resourceType: "route_table", resourceId: table?.id, draft: { destination, target, editingRouteId: editingId } });
  function routeErrors(nextDestination: string, nextTarget: string) {
    const validation = validateNetworkInput("route", { destination: nextDestination, target: nextTarget });
    if (nextTarget === "igw" && !hasGateway) validation.errors.target = "Buat internet gateway pada VPC ini terlebih dahulu.";
    if (routes.rows.some((row) => row.id !== editingId && row.destination === nextDestination.trim())) validation.errors.destination = "Route untuk tujuan ini sudah tersedia. Periksa daftar route.";
    return validation;
  }
  async function addRoute(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!table || disabled || routes.loading || routes.error) return;
    const validation = routeErrors(destination, target);
    if (Object.keys(validation.errors).length) { mutation.invalid(validation.errors); return; }
    await mutation.run<NetworkRoute>(`route-tables/${table.id}/routes${editingId ? `/${editingId}` : ""}`, editingId ? "PUT" : "POST", validation.payload, editingId ? "Route berhasil diperbarui." : "Route berhasil ditambahkan.", async () => { setDestination(""); setEditingId(null); await routes.reload(); });
  }
  return <div className="network-form-card network-section-body">
    <h2>Route Table Settings</h2>
    <NetworkInfo title="Route table yang tersedia">Gunakan route table dari layanan NETRA. Pembuatan dan penggantian nama route table belum tersedia; asosiasi subnet ditampilkan sesuai data yang dikembalikan.</NetworkInfo>
    {!tables.length ? <div className="network-empty">{unavailable ? "Data route table belum dapat dimuat." : "Belum ada route table pada VPC ini."}<Link className="network-text-link" href={`/VPC-lite/create?step=subnets&vpc=${vpc.id}`}>Buat subnet atau perbarui data setelah konfigurasi di backend.</Link></div> : <>
      <NetworkField id="route-table" label="Route Table" required resourceId={table?.id}>
        <NetworkSelect id="route-table" value={table?.id ?? ""} disabled={disabled} onChange={(event) => { setTableId(event.target.value); setConfirmId(null); setEditingId(null); setDestination(""); setTarget("local"); mutation.clear(); }}>
          <option value="" disabled>Select a route table</option>
          {tables.map((row) => <option key={row.id} value={row.id}>{subnets.find((item) => item.id === row.subnet_id)?.name ?? row.subnet_id} — {row.id}</option>)}
        </NetworkSelect>
      </NetworkField>
      <NetworkSummary rows={[["VPC", `${vpc.name} (${vpc.cidr})`], ["Route table ID", table?.id], ["Asosiasi subnet", subnet ? `${subnet.name} (${subnet.cidr})` : table?.subnet_id], ["Routes", routes.loading ? "Memuat…" : routes.error ? "Belum dapat dimuat" : String(routes.rows.length)]]} />
      {routes.error && <NetworkInfo tone="error">{routes.error} <button type="button" className="network-text-link" onClick={() => void routes.reload()}>Coba lagi</button></NetworkInfo>}
      <div className="network-table-scroll"><table className="network-table"><caption>Routes pada route table yang dipilih</caption><thead><tr><th>Destination</th><th>Target</th><th>Actions</th></tr></thead><tbody>
        {routes.rows.map((row) => <tr key={row.id}><td>{row.destination}</td><td>{row.target}</td><td>
          <button type="button" className="network-text-link" disabled={disabled || routes.loading || !!routes.error} aria-label={`Edit route ${row.destination}`} onClick={() => { mutation.clear(); setEditingId(row.id); setDestination(row.destination); setTarget(row.target as "local" | "igw"); setConfirmId(null); document.getElementById("route-destination")?.focus(); }}><FiEdit2 /> Edit</button>{" "}
          {confirmId === row.id ? <div className="network-row-actions"><button type="button" className="network-danger" disabled={disabled} onClick={() => void mutation.run(`route-tables/${table!.id}/routes/${row.id}`, "DELETE", undefined, "Route berhasil dihapus.", async () => { setConfirmId(null); if (editingId === row.id) { setEditingId(null); setDestination(""); setTarget("local"); } await routes.reload(); })}>Konfirmasi hapus</button><button type="button" disabled={disabled} onClick={() => setConfirmId(null)}>Batal</button></div> : <button type="button" className="network-text-link" disabled={disabled} aria-label={`Hapus route ${row.destination}`} onClick={() => setConfirmId(row.id)}><FiTrash2 /> Hapus</button>}
        </td></tr>)}
        {!routes.rows.length && <tr><td colSpan={3}>{routes.loading ? "Memuat routes…" : routes.error ? "Data routes tidak tersedia." : "Belum ada route yang dikembalikan layanan."}</td></tr>}
      </tbody></table></div>
      <form className="network-inline-form" onSubmit={addRoute} noValidate>
        <h3>{editingId ? "Edit Route" : "Add Route"}</h3><div className="network-field-grid">
          <NetworkField onApply={(value) => { setDestination(value); mutation.revalidate(routeErrors(value, target).errors, ["destination"]); }} id="route-destination" label="Destination IPv4 CIDR" required error={mutation.fields.destination}>
            <input id="route-destination" value={destination} placeholder="0.0.0.0/0" disabled={disabled} aria-invalid={!!mutation.fields.destination} aria-describedby={mutation.fields.destination ? "route-destination-error" : undefined} onChange={(event) => { setDestination(event.target.value); mutation.revalidate(routeErrors(event.target.value, target).errors, ["destination"]); }} />
          </NetworkField>
          <NetworkField id="route-target" label="Target" required error={mutation.fields.target}>
            <NetworkSelect id="route-target" value={target} disabled={disabled} aria-invalid={!!mutation.fields.target} onChange={(event) => { setTarget(event.target.value as "local" | "igw"); mutation.revalidate(routeErrors(destination, event.target.value).errors, ["target"]); }}><option value="local">local</option><option value="igw">igw — Internet Gateway</option></NetworkSelect>
          </NetworkField>
        </div>
        {!hasGateway && <p className="network-muted">Untuk target igw, <Link className="network-text-link" href={`/VPC-lite/create?step=internet-gateways&vpc=${vpc.id}`}>buat Internet Gateway</Link> pada VPC ini terlebih dahulu.</p>}
        <div className="network-form-actions">{editingId && <button type="button" className="network-button" disabled={disabled} onClick={() => { setEditingId(null); setDestination(""); setTarget("local"); mutation.clear(); }}>Cancel Edit</button>}<button type="submit" className="network-button primary" disabled={disabled || !table || routes.loading || !!routes.error}>{editingId ? <FiEdit2 /> : <FiPlus />} {mutation.pending ? "Menyimpan…" : editingId ? "Save Route" : "Add Route"}</button></div>
      </form>
    </>}
  </div>;
}
