"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { FiPlus } from "react-icons/fi";
import type { Vpc, NetworkRoute, NaclRule } from "@/lib/network-contract";
import { networkConfigurationHref, vpcDetailLabels, type VpcDetailTab, type scopeVpcResources } from "@/lib/vpc-details";
import type { NetworkBatch } from "./useVpcDetails";
import { NetworkInfo } from "./NetworkUI";
import VpcResourceMap from "./VpcResourceMap";
import type { NetworkRowResource } from "@/lib/network-actions";
import type { NetworkRowMenu } from "./useNetworkRowMenu";

type ScopedResources = ReturnType<typeof scopeVpcResources>;
type ResourceStatus = { loading: boolean; error: string };
type Props = {
  vpc: Vpc; tab: VpcDetailTab; resources: ScopedResources; routes: NetworkBatch<NetworkRoute>; rules: NetworkBatch<NaclRule>;
  status: { subnets: ResourceStatus; tables: ResourceStatus; gateways: ResourceStatus; nacls: ResourceStatus; workloads: ResourceStatus };
  selectedId?: string; onSelect: (id: string) => void; onOpen: (tab: VpcDetailTab, id?: string) => void;
  busy: boolean;
  menu: NetworkRowMenu;
};

export function VpcFacts({ rows }: { rows: [string, ReactNode][] }) {
  return <dl className="vpc-facts">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

function ResourceId({ value }: { value: string }) { return <span className="vpc-resource-id" title={value}>{value}</span>; }
function SubnetType({ value }: { value: string }) { return <span className={`vpc-type-badge ${value === "public" ? "public" : ""}`}>{value}</span>; }

export default function VpcDetailPanels({ vpc, tab, resources, routes, rules, status, selectedId, onSelect, onOpen, busy, menu }: Props) {
  const [direction, setDirection] = useState<"inbound" | "outbound">("inbound");
  const menuResource = (id: string, name: string): NetworkRowResource => ({
    collection: tab === "resource-map" || tab === "tags" ? "vpcs" : tab,
    id, name, vpcId: vpc.id,
    subnetId: tab === "subnets" ? id : tab === "route-tables" ? resources.tables.find((row) => row.id === id)?.subnet_id : tab === "nacls" ? resources.nacls.find((row) => row.id === id)?.subnet_id : undefined,
  });
  const selectProps = (id: string, label: string) => ({
    tabIndex: busy ? -1 : 0,
    "data-selected": selectedId ? selectedId === id : false,
    "aria-label": `Select ${label}`,
    "data-menu-open": menu.isOpen(menuResource(id, label)),
    onContextMenu: (event: React.MouseEvent<HTMLTableRowElement>) => { onSelect(id); menu.openMenu(event, menuResource(id, label)); },
    onClick: (event: React.MouseEvent<HTMLTableRowElement>) => { if (!busy && !(event.target as Element).closest("button,a")) onSelect(id); },
    onKeyDown: (event: React.KeyboardEvent<HTMLTableRowElement>) => { menu.onRowKeyDown(event, menuResource(id, label)); if (!event.defaultPrevented && !busy && event.target === event.currentTarget && ["Enter", " "].includes(event.key)) { event.preventDefault(); onSelect(id); } },
  });
  function header(description: string, action?: ReactNode) {
    return <div className="vpc-panel-heading"><div><h2>{vpcDetailLabels[tab]}</h2><p>{description}</p></div>{action}</div>;
  }
  function empty(columns: number, state: ResourceStatus, length: number) {
    if (length && !state.error) return null;
    return <tr><td colSpan={columns} className="vpc-empty" role="status">{state.loading ? "Memuat resource…" : state.error ? "Data resource belum tersedia. Coba perbarui data." : "Belum ada resource pada VPC ini."}</td></tr>;
  }
  const attached = (subnetId: string) => status.workloads.error ? "—" : status.workloads.loading ? "Memuat…" : resources.workloads.filter((row) => row.subnet_id === subnetId).map((row) => row.name).join(", ") || "—";
  function routeValues(subnetId: string) {
    const tables = resources.tables.filter((row) => row.subnet_id === subnetId);
    const paths = tables.map((row) => `route-tables/${row.id}/routes`);
    return { rows: paths.flatMap((path) => routes.rows[path] ?? []), unavailable: routes.loading || paths.some((path) => !routes.rows[path]) || !!status.tables.error };
  }
  if (tab === "resource-map") return <VpcResourceMap vpc={vpc} subnets={resources.subnets} tables={resources.tables} gateways={resources.gateways} routes={routes} errors={{ subnets: status.subnets.error, tables: status.tables.error, gateways: status.gateways.error }} onOpen={onOpen} />;
  if (tab === "tags") return <>
    {header("Optional resource metadata", <button type="button" className="network-button primary" disabled title="Tag belum tersedia pada layanan"><FiPlus /> Add Tag</button>)}
    <div className="network-table-scroll"><table className="network-table" aria-label="VPC tags"><thead><tr><th>Key</th><th>Value</th></tr></thead><tbody><tr><td colSpan={2} className="vpc-empty">Layanan NETRA belum menyediakan data atau penyimpanan tag untuk VPC.</td></tr></tbody></table></div>
  </>;
  if (tab === "subnets") {
    const selected = selectedId ? resources.subnets.find((row) => row.id === selectedId) : resources.subnets[0];
    const selectedTables = resources.tables.filter((row) => row.subnet_id === selected?.id);
    const selectedNacls = resources.nacls.filter((row) => row.subnet_id === selected?.id);
    const selectedRoutes = selected ? routeValues(selected.id) : null;
    return <>
      {header("Kelola subnet public dan private di VPC ini.", <Link className="network-button primary" href={networkConfigurationHref(vpc.id, "subnets")}><FiPlus /> Create Subnet</Link>)}
      <div className="network-table-scroll"><table className="network-table vpc-detail-table" aria-label="VPC subnets"><thead><tr>{["Name", "CIDR", "Type", "Route table", "Default route", "Workloads", "Actions"].map((label) => <th key={label}>{label}</th>)}</tr></thead><tbody>
        {!status.subnets.error && resources.subnets.map((row) => { const route = routeValues(row.id); return <tr key={row.id} {...selectProps(row.id, row.name)} data-selected={selected?.id === row.id}>
          <td><button type="button" className="network-text-link" onClick={() => onSelect(row.id)}>{row.name}</button></td><td>{row.cidr}</td><td><SubnetType value={row.type} /></td>
          <td>{status.tables.error ? "—" : resources.tables.filter((table) => table.subnet_id === row.id).map((table) => <button key={table.id} type="button" className="network-text-link vpc-resource-id" title={table.id} onClick={() => onOpen("route-tables", table.id)}>{table.id}</button>)}</td>
          <td>{route.unavailable ? "—" : route.rows.filter((item) => item.destination === "0.0.0.0/0").map((item) => item.target).join(", ") || "—"}</td><td>{attached(row.id)}</td><td className="network-actions-cell">{menu.button(menuResource(row.id, row.name))}</td>
        </tr>; })}{empty(7, status.subnets, resources.subnets.length)}
      </tbody></table></div>
      {selected && !status.subnets.error && <section className="vpc-selected-card"><div className="network-section-heading"><h3>Dipilih: {selected.name}</h3><SubnetType value={selected.type} /></div><VpcFacts rows={[["Route table", status.tables.error ? "—" : selectedTables.map((row) => row.id).join(", ") || "—"], ["Network ACL", status.nacls.error ? "—" : selectedNacls.map((row) => row.name).join(", ") || "—"], ["Default route", selectedRoutes?.unavailable ? "—" : selectedRoutes?.rows.filter((row) => row.destination === "0.0.0.0/0").map((row) => `${row.destination} → ${row.target}`).join(", ") || "—"], ["Attached workloads", attached(selected.id)]]} /></section>}
    </>;
  }
  if (tab === "route-tables") {
    const selected = selectedId ? resources.tables.find((row) => row.id === selectedId) : resources.tables[0];
    const selectedRoutes = selected ? routes.rows[`route-tables/${selected.id}/routes`] : undefined;
    const selectedSubnet = resources.subnets.find((row) => row.id === selected?.subnet_id);
    return <>
      {header("Lihat route table dan routes yang disediakan untuk VPC ini.")}
      <div className="network-table-scroll"><table className="network-table vpc-detail-table" aria-label="VPC route tables"><thead><tr>{["Route Table ID", "Subnet", "Type", "Destination", "Target", "Workloads", "Actions"].map((label) => <th key={label}>{label}</th>)}</tr></thead><tbody>
        {!status.tables.error && resources.tables.map((row) => { const subnet = resources.subnets.find((item) => item.id === row.subnet_id); const values = routes.rows[`route-tables/${row.id}/routes`]; return <tr key={row.id} {...selectProps(row.id, `route table ${row.id}`)} data-selected={selected?.id === row.id}>
          <td><button type="button" className="network-text-link vpc-resource-id" title={row.id} onClick={() => onSelect(row.id)}>{row.id}</button></td><td>{subnet?.name ?? row.subnet_id}</td><td>{subnet ? <SubnetType value={subnet.type} /> : "—"}</td><td>{values ? values.map((item) => <div key={item.id}>{item.destination}</div>) : routes.loading ? "Memuat…" : "—"}</td><td>{values ? values.map((item) => <div key={item.id}>{item.target}</div>) : "—"}</td><td>{attached(row.subnet_id)}</td><td className="network-actions-cell">{menu.button(menuResource(row.id, row.id))}</td>
        </tr>; })}{empty(7, status.tables, resources.tables.length)}
      </tbody></table></div>
      {selected && !status.tables.error && <section className="vpc-selected-card"><h3>Dipilih: <ResourceId value={selected.id} /></h3><VpcFacts rows={[["Local routes", selectedRoutes?.filter((row) => row.target === "local").map((row) => row.destination).join(", ") || "—"], ["Default route", selectedRoutes?.filter((row) => row.destination === "0.0.0.0/0").map((row) => `${row.destination} → ${row.target}`).join(", ") || "—"], ["Associated subnet", selectedSubnet?.name ?? selected.subnet_id], ["Routes", selectedRoutes ? selectedRoutes.length : routes.loading ? "Memuat…" : "Belum tersedia"]]} /></section>}
    </>;
  }
  if (tab === "internet-gateways") {
    const selected = selectedId ? resources.gateways.find((row) => row.id === selectedId) : resources.gateways[0];
    return <>
      {header("Internet gateways yang terhubung ke VPC ini.", <Link className="network-button primary" href={networkConfigurationHref(vpc.id, "internet-gateways")}><FiPlus /> Create Internet Gateway</Link>)}
      <div className="network-table-scroll"><table className="network-table vpc-detail-table" aria-label="VPC internet gateways"><thead><tr><th>Gateway ID</th><th>VPC</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        {!status.gateways.error && resources.gateways.map((row) => <tr key={row.id} {...selectProps(row.id, `internet gateway ${row.id}`)} data-selected={selected?.id === row.id}><td><button type="button" className="network-text-link vpc-resource-id" title={row.id} onClick={() => onSelect(row.id)}>{row.id}</button></td><td>{vpc.name}</td><td>{row.status}</td><td className="network-actions-cell">{menu.button(menuResource(row.id, row.id))}</td></tr>)}{empty(4, status.gateways, resources.gateways.length)}
      </tbody></table></div>
      {selected && !status.gateways.error && <section className="vpc-selected-card"><h3>Dipilih: <ResourceId value={selected.id} /></h3><VpcFacts rows={[["Gateway ID", selected.id], ["VPC", vpc.name], ["Status", selected.status], ["Egress interface", "Belum disediakan layanan"]]} /></section>}
    </>;
  }
  const selected = selectedId ? resources.nacls.find((row) => row.id === selectedId) : resources.nacls[0];
  const selectedRules = selected ? rules.rows[`nacls/${selected.id}/rules`] : undefined;
  const ruleError = selected ? rules.errors[`nacls/${selected.id}/rules`] : "";
  const counts = (id: string, value: "inbound" | "outbound") => {
    const values = rules.rows[`nacls/${id}/rules`];
    return values ? `${values.filter((row) => row.direction === value).length} Rules` : rules.loading ? "Memuat…" : "—";
  };
  return <>
    {header("Lihat Network ACL dan aturan inbound/outbound pada VPC ini.")}
    <div className="network-table-scroll"><table className="network-table vpc-detail-table" aria-label="VPC network ACLs"><thead><tr><th>Name</th><th>Subnet</th><th>Inbound</th><th>Outbound</th><th>Actions</th></tr></thead><tbody>
      {!status.nacls.error && resources.nacls.map((row) => <tr key={row.id} {...selectProps(row.id, row.name)} data-selected={selected?.id === row.id}><td><button type="button" className="network-text-link" onClick={() => onSelect(row.id)}>{row.name}</button></td><td>{resources.subnets.find((subnet) => subnet.id === row.subnet_id)?.name ?? row.subnet_id}</td><td>{counts(row.id, "inbound")}</td><td>{counts(row.id, "outbound")}</td><td className="network-actions-cell">{menu.button(menuResource(row.id, row.name))}</td></tr>)}{empty(5, status.nacls, resources.nacls.length)}
    </tbody></table></div>
    {selected && !status.nacls.error && <section className="vpc-selected-card"><h3>Dipilih: {selected.name}</h3>
      <div className="network-tabs" role="tablist" aria-label="NACL rule direction">{(["inbound", "outbound"] as const).map((item) => <button key={item} type="button" role="tab" id={`detail-rule-${item}`} aria-selected={direction === item} aria-controls="detail-rules" onClick={() => setDirection(item)}>{item === "inbound" ? "Inbound Rules" : "Outbound Rules"}</button>)}</div>
      {ruleError && <NetworkInfo tone="error">{ruleError}</NetworkInfo>}
      <div id="detail-rules" role="tabpanel" aria-labelledby={`detail-rule-${direction}`} className="network-table-scroll"><table className="network-table" aria-label={`${direction} NACL rules`}><thead><tr>{["Rule #", "Protocol", "CIDR", "Port", "Action"].map((label) => <th key={label}>{label}</th>)}</tr></thead><tbody>{selectedRules?.filter((row) => row.direction === direction).sort((a, b) => a.rule_no - b.rule_no).map((row) => <tr key={row.id}><td>{row.rule_no}</td><td>{row.protocol.toUpperCase()}</td><td>{row.cidr}</td><td>{row.port_from === null && row.port_to === null ? "All" : row.port_from === row.port_to ? row.port_from : `${row.port_from ?? "—"}–${row.port_to ?? "—"}`}</td><td><span className={`network-rule-badge ${row.action}`}>{row.action}</span></td></tr>)}{!selectedRules?.some((row) => row.direction === direction) && <tr><td colSpan={5} className="vpc-empty">{rules.loading ? "Memuat aturan…" : ruleError ? "Data aturan belum tersedia." : `Belum ada aturan ${direction}.`}</td></tr>}</tbody></table></div>
    </section>}
  </>;
}
