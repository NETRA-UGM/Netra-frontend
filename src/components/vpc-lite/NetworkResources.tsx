"use client";

import Link from "next/link";
import { useState } from "react";
import { FiPlus, FiSearch } from "react-icons/fi";
import { validateNetworkInput, type NetworkCollection, type NetworkStep } from "@/lib/network-contract";
import { NetworkField, NetworkHeading, NetworkInfo, NetworkSelect } from "./NetworkUI";
import { useNetworkResources, type NetworkResourcesData } from "./useNetworkResources";
import { useNetworkMutation } from "./useNetworkMutation";
import VpcTable from "./VpcTable";
import ResourceDeleteDialog, { type DeletableResource } from "./ResourceDeleteDialog";
import NetworkWorkloadDialog from "./NetworkWorkloadDialog";
import { useNetworkRowMenu } from "./useNetworkRowMenu";
import type { NetworkRowResource } from "@/lib/network-actions";

const labels: Record<NetworkCollection, string> = { vpcs: "Your VPCs", subnets: "Subnets", "route-tables": "Route Tables", "internet-gateways": "Internet Gateways", nacls: "Network ACLs" };
const columns: Record<NetworkCollection, string[]> = { vpcs: ["Name", "IPv4 CIDR", "VPC ID"], subnets: ["Name", "VPC", "IPv4 CIDR", "Type", "Gateway IP", "Bridge"], "route-tables": ["Route Table ID", "VPC", "Subnet"], "internet-gateways": ["Gateway ID", "VPC", "Status"], nacls: ["Name", "VPC", "Subnet", "NACL ID"] };

function getRows(resource: NetworkCollection, data: NetworkResourcesData) {
  const vpcName = (id: string) => data.vpcs.rows.find((row) => row.id === id)?.name ?? id;
  const subnet = (id: string) => data.subnets.rows.find((row) => row.id === id);
  switch (resource) {
    case "vpcs": return data.vpcs.rows.map((row) => ({ id: row.id, vpcId: row.id, cells: [row.name, row.cidr, row.id] }));
    case "subnets": return data.subnets.rows.map((row) => ({ id: row.id, vpcId: row.vpc_id, subnetId: row.id, cells: [row.name, vpcName(row.vpc_id), row.cidr, row.type, row.gateway_ip, row.bridge_name] }));
    case "route-tables": return data.tables.rows.map((row) => ({ id: row.id, vpcId: row.vpc_id, subnetId: row.subnet_id, cells: [row.id, vpcName(row.vpc_id), subnet(row.subnet_id)?.name ?? row.subnet_id] }));
    case "internet-gateways": return data.gateways.rows.map((row) => ({ id: row.id, vpcId: row.vpc_id, cells: [row.id, vpcName(row.vpc_id), row.status] }));
    case "nacls": return data.nacls.rows.map((row) => ({ id: row.id, vpcId: subnet(row.subnet_id)?.vpc_id ?? "", subnetId: row.subnet_id, cells: [row.name, subnet(row.subnet_id) ? vpcName(subnet(row.subnet_id)!.vpc_id) : "—", subnet(row.subnet_id)?.name ?? row.subnet_id, row.id] }));
  }
}

export default function NetworkResources({ resource, initialQuery, initialVpcId }: { resource: NetworkCollection; initialQuery: string; initialVpcId: string }) {
  const data = useNetworkResources({ collection: resource });
  const [query, setQuery] = useState(initialQuery);
  const [vpcId, setVpcId] = useState(initialVpcId);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [renameName, setRenameName] = useState("");
  const [selected, setSelected] = useState<string[]>(() => initialVpcId ? [initialVpcId] : []);
  const [deleting, setDeleting] = useState<DeletableResource | null>(null);
  const [connection, setConnection] = useState<{ kind: "attach" | "detach"; resource: NetworkRowResource } | null>(null);
  const mutation = useNetworkMutation();
  const canRename = resource === "vpcs" || resource === "subnets" || resource === "nacls";
  const current = { vpcs: data.vpcs, subnets: data.subnets, "route-tables": data.tables, "internet-gateways": data.gateways, nacls: data.nacls }[resource];
  const rows = getRows(resource, data).filter((row) => (!vpcId || row.vpcId === vpcId) && row.cells.some((cell) => cell.toLowerCase().includes(query.trim().toLowerCase())));
  const step: NetworkStep = resource === "vpcs" ? "vpc" : resource;
  const creationLink = (target: NetworkStep, selected = vpcId) => `/VPC-lite/create?${new URLSearchParams({ step: target, ...(selected ? { vpc: selected } : {}) })}`;
  const lookupError = resource === "nacls" ? data.subnets.error : "";
  const loading = current.loading || (resource === "nacls" && data.subnets.loading);
  const error = current.error || lookupError;
  const selectedIds = selected.filter((id) => data.vpcs.rows.some((row) => row.id === id));
  const rowMenu = useNetworkRowMenu({
    disabled: mutation.pending || mutation.uncertain || loading || !!error,
    onRename: (row) => { mutation.clear(); setRenaming({ id: row.id, name: row.name }); setRenameName(row.name); requestAnimationFrame(() => document.getElementById("resource-rename")?.focus()); },
    onDelete: (row) => { mutation.clear(); setRenaming(null); setDeleting(row); },
    onConnection: (kind, row) => { mutation.clear(); setRenaming(null); setConnection({ kind, resource: row }); },
  });
  const menuResource = (row: { id: string; vpcId: string; subnetId?: string; cells: string[] }): NetworkRowResource => ({ collection: resource, id: row.id, name: row.cells[0], vpcId: row.vpcId, subnetId: row.subnetId });
  return <div className={`network-resources${resource === "vpcs" ? " vpc-inventory" : ""}`}>
    <NetworkHeading title={<>{labels[resource]}{resource === "vpcs" && !current.loading && !error && <span className="vpc-heading-count">({selectedIds.length}/{current.rows.length})</span>}</>} breadcrumb={labels[resource]} description={resource === "vpcs" ? "Overview of your virtual private networks in NETRA." : `Manage ${labels[resource].toLowerCase()} available in NETRA.`} refreshing={data.loading || mutation.pending} onRefresh={() => void data.reload()} creation={false} actions={resource === "vpcs" ? <Link className="network-button primary" href="/VPC-lite/create"><FiPlus /> Create VPC</Link> : undefined} />
    <section className={resource === "vpcs" ? "vpc-table-panel vpc-list-panel" : "network-form-card network-section-body"}>
      {resource !== "vpcs" && <div className="network-section-heading"><h2>{labels[resource]} {error ? "" : `(${current.rows.length})`}</h2>{(resource === "subnets" || resource === "internet-gateways") && <Link className="network-button primary" href={creationLink(step)}><FiPlus />{resource === "subnets" ? "Create Subnet" : "Create Internet Gateway"}</Link>}</div>}
      {resource !== "vpcs" && <div className="network-list-filters"><label className="network-list-search"><FiSearch aria-hidden="true" /><input aria-label={`Search ${labels[resource]}`} placeholder="Search resources" value={query} onChange={(event) => setQuery(event.target.value)} /></label><label className="network-list-scope"><span>VPC</span><NetworkSelect aria-label="Filter by VPC" value={vpcId} disabled={data.vpcs.loading || !!data.vpcs.error} onChange={(event) => setVpcId(event.target.value)}><option value="">All VPCs</option>{data.vpcs.rows.map((row) => <option key={row.id} value={row.id}>{row.name} ({row.cidr})</option>)}</NetworkSelect></label></div>}
      {error && <NetworkInfo tone="error">{error} <button type="button" className="network-text-link" onClick={() => void data.reload()}>Coba lagi</button></NetworkInfo>}
      {mutation.error && <NetworkInfo tone="error">{mutation.error}</NetworkInfo>}
      {mutation.notice && <div role="status"><NetworkInfo tone="success">{mutation.notice}</NetworkInfo></div>}
      {mutation.uncertain && <NetworkInfo title="Periksa hasil perubahan"><button type="button" className="network-button" disabled={data.loading} onClick={() => void data.reload()}>Perbarui data</button><button type="button" className="network-button" disabled={data.loading} onClick={mutation.reviewed}>Saya sudah memeriksa hasil perubahan</button></NetworkInfo>}
      {renaming && canRename && <form className="network-inline-form" noValidate onSubmit={async (event) => {
        event.preventDefault();
        if (current.loading || error) return;
        const validation = validateNetworkInput("name", { name: renameName });
        if (Object.keys(validation.errors).length) { mutation.invalid(validation.errors); return; }
        await mutation.run(`${resource}/${renaming.id}`, "PATCH", validation.payload, "Nama resource berhasil diperbarui.", async () => { setRenaming(null); await data.reload(); });
      }}>
        <h3>Rename {renaming.name}</h3>
        <NetworkField id="resource-rename" label="Name" required error={mutation.fields.name} hint="Gunakan 1–100 karakter: huruf, angka, spasi, titik, garis bawah, atau tanda hubung."><input id="resource-rename" maxLength={100} value={renameName} disabled={mutation.pending || mutation.uncertain} aria-invalid={!!mutation.fields.name} aria-describedby={mutation.fields.name ? "resource-rename-error" : "resource-rename-hint"} onChange={(event) => setRenameName(event.target.value)} /></NetworkField>
        <div className="network-form-actions"><button type="button" className="network-button" disabled={mutation.pending} onClick={() => { setRenaming(null); mutation.clear(); }}>Cancel</button><button type="submit" className="network-button primary" disabled={mutation.pending || mutation.uncertain || current.loading || !!error}>{mutation.pending ? "Menyimpan…" : "Save Name"}</button></div>
      </form>}
      {data.vpcs.error && !current.error && resource !== "vpcs" && <NetworkInfo tone="error">Nama dan filter VPC belum dapat dimuat. Resource ditampilkan dengan ID yang tersedia.</NetworkInfo>}
      {!!vpcId && !data.vpcs.loading && !data.vpcs.error && !data.vpcs.rows.some((row) => row.id === vpcId) && <NetworkInfo tone="error">VPC yang dipilih sudah tidak tersedia. Ubah filter ke All VPCs.</NetworkInfo>}
      {resource === "vpcs" ? <VpcTable rows={data.vpcs.rows.filter((row) => !vpcId || row.id === vpcId)} query={query} onQueryChange={setQuery} loading={loading} error={error} selectedIds={selectedIds} busy={mutation.pending || mutation.uncertain} onToggle={(id) => setSelected((previous) => previous.includes(id) ? previous.filter((value) => value !== id) : [...previous, id])} onToggleAll={(ids) => setSelected((previous) => ids.every((id) => previous.includes(id)) ? previous.filter((id) => !ids.includes(id)) : [...new Set([...previous, ...ids])])} menu={rowMenu} /> : <div className="network-table-scroll"><table className="network-table"><thead><tr>{columns[resource].map((column) => <th key={column}>{column}</th>)}<th>Actions</th></tr></thead><tbody>
        {!error && rows.map((row) => <tr key={row.id} tabIndex={0} data-menu-open={rowMenu.isOpen(menuResource(row))} onContextMenu={(event) => rowMenu.openMenu(event, menuResource(row))} onKeyDown={(event) => rowMenu.onRowKeyDown(event, menuResource(row))}>{row.cells.map((cell, index) => <td key={index}>{cell}</td>)}<td className="network-actions-cell">{rowMenu.button(menuResource(row))}</td></tr>)}
        {(error || !rows.length) && <tr><td colSpan={columns[resource].length + 1} className="network-empty" role="status">{loading ? "Memuat resource…" : error ? "Data belum tersedia. Coba perbarui." : query || vpcId ? "Tidak ada resource yang cocok dengan filter." : "Belum ada resource. Mulai dari VPC dan subnet untuk menyiapkan jaringan."}</td></tr>}
      </tbody></table></div>}
      <p className="network-muted">{error ? "Jumlah resource belum dapat dipastikan." : `${rows.length} dari ${current.rows.length} resource ditampilkan.`}</p>
    </section>
    {resource === "vpcs" && <footer className="network-footer"><span>{selectedIds.length} VPC selected • {error ? "Data belum tersedia" : `Showing ${rows.length} of ${current.rows.length}`}</span><span>NETRA • Linux networking</span></footer>}
    {deleting && <ResourceDeleteDialog resource={deleting} mutation={mutation} onClose={() => setDeleting(null)} onDeleted={async () => { await data.reload(); }} />}
    {connection && <NetworkWorkloadDialog key={`${connection.kind}:${connection.resource.id}`} kind={connection.kind} resource={connection.resource} mutation={mutation} onClose={() => setConnection(null)} onSaved={data.reload} />}
    {rowMenu.menu}
  </div>;
}
