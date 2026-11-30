"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FiChevronRight, FiTrash2 } from "react-icons/fi";
import type { Workload } from "@/lib/dashboard";
import type { NetworkRoute, NaclRule } from "@/lib/network-contract";
import { scopeVpcResources, vpcDetailHref, vpcDetailTabs, vpcDetailLabels, type VpcDetailTab } from "@/lib/vpc-details";
import { useNetworkList, useNetworkResources } from "./useNetworkResources";
import { useNetworkBatch, useVpcRecord } from "./useVpcDetails";
import { useNetworkMutation } from "./useNetworkMutation";
import { NetworkHeading, NetworkInfo } from "./NetworkUI";
import VpcTable from "./VpcTable";
import VpcDetailPanels, { VpcFacts } from "./VpcDetailPanels";
import ResourceRenameForm from "./ResourceRenameForm";
import ResourceDeleteDialog, { type DeletableResource } from "./ResourceDeleteDialog";
import NetworkWorkloadDialog from "./NetworkWorkloadDialog";
import { useNetworkRowMenu } from "./useNetworkRowMenu";
import type { NetworkRowResource } from "@/lib/network-actions";

export default function VpcDetails({ id, activeTab, initialSelectedId }: { id: string; activeTab: VpcDetailTab; initialSelectedId: string }) {
  const router = useRouter();
  const record = useVpcRecord(id);
  const data = useNetworkResources({ vpcId: id });
  const workloads = useNetworkList<Workload>("workloads");
  const mutation = useNetworkMutation();
  const [changingTab, startTabChange] = useTransition();
  const [query, setQuery] = useState("");
  const [version, setVersion] = useState(0);
  const [selection, setSelection] = useState<Partial<Record<VpcDetailTab, string>>>(() => initialSelectedId ? { [activeTab]: initialSelectedId } : {});
  const [renaming, setRenaming] = useState<{ collection: "vpcs" | "subnets" | "nacls"; id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState<DeletableResource | null>(null);
  const [connection, setConnection] = useState<{ kind: "attach" | "detach"; resource: NetworkRowResource } | null>(null);
  const resources = scopeVpcResources(id, { subnets: data.subnets.rows, tables: data.tables.rows, gateways: data.gateways.rows, nacls: data.nacls.rows, workloads: workloads.rows });
  const routes = useNetworkBatch<NetworkRoute>(resources.tables.map((row) => `route-tables/${row.id}/routes`), version);
  const rules = useNetworkBatch<NaclRule>(resources.nacls.map((row) => `nacls/${row.id}/rules`), version);
  const vpc = record.vpc;
  const busy = mutation.pending || mutation.uncertain;
  const refreshing = record.loading || data.loading || workloads.loading || routes.loading || rules.loading;
  async function refresh() {
    await Promise.all([record.reload(), data.reload(), workloads.reload()]);
    setVersion((previous) => previous + 1);
  }
  function openTab(tab: VpcDetailTab, resourceId?: string) {
    if (mutation.pending || changingTab) return;
    if (resourceId) setSelection((previous) => ({ ...previous, [tab]: resourceId }));
    if (tab !== activeTab) startTabChange(() => router.replace(vpcDetailHref(id, tab), { scroll: false }));
  }
  function rename(collection: "vpcs" | "subnets" | "nacls", resourceId: string, name: string) {
    mutation.clear(); setRenaming({ collection, id: resourceId, name });
    requestAnimationFrame(() => document.getElementById("resource-rename")?.focus());
  }
  const status = {
    subnets: data.subnets,
    tables: { loading: data.tables.loading || data.subnets.loading, error: data.tables.error || data.subnets.error },
    gateways: data.gateways,
    nacls: { loading: data.nacls.loading || data.subnets.loading, error: data.nacls.error || data.subnets.error },
    workloads,
  };
  const rowMenu = useNetworkRowMenu({
    disabled: busy || refreshing || !vpc || !!record.error,
    onRename: (row) => rename(row.collection, row.id, row.name),
    onDelete: (row) => { mutation.clear(); setRenaming(null); setDeleting(row); },
    onConnection: (kind, row) => { mutation.clear(); setRenaming(null); setConnection({ kind, resource: row }); },
  });
  return <div className="vpc-details-page">
    <NetworkHeading title={vpc?.name ?? "VPC details"} description={id} breadcrumb={vpc?.name ?? "VPC details"} creation={false} breadcrumbTrail={<><Link href="/VPC-lite/vpcs">Your VPCs</Link><FiChevronRight /><span aria-current="page">{vpc?.name ?? "VPC details"}</span></>} refreshing={refreshing || mutation.pending} onRefresh={() => void refresh()} actions={<button type="button" className="network-button vpc-delete-button" disabled={!vpc || busy || record.loading} onClick={() => { if (vpc) { mutation.clear(); setDeleting({ collection: "vpcs", id: vpc.id, name: vpc.name }); } }}><FiTrash2 /> Delete VPC</button>} />
    {record.loading && !vpc && <p className="vpc-empty" role="status">Memuat detail VPC…</p>}
    {record.error && <NetworkInfo tone="error" title={record.missing ? "VPC tidak ditemukan" : "Detail VPC belum dapat dimuat"}>{record.error} <Link className="network-text-link" href="/VPC-lite/vpcs">Kembali ke Your VPCs</Link></NetworkInfo>}
    {mutation.error && !deleting && <NetworkInfo tone="error">{mutation.error}</NetworkInfo>}
    {mutation.notice && <div role="status"><NetworkInfo tone="success">{mutation.notice}</NetworkInfo></div>}
    {mutation.uncertain && <NetworkInfo title="Periksa hasil perubahan"><button type="button" className="network-button" disabled={refreshing} onClick={() => void refresh()}>Perbarui data</button><button type="button" className="network-button" disabled={refreshing} onClick={mutation.reviewed}>Saya sudah memeriksa hasil perubahan</button></NetworkInfo>}
    {vpc && <>
      <section className="vpc-table-panel vpc-detail-list-panel"><VpcTable rows={[vpc]} query={query} onQueryChange={setQuery} loading={record.loading} error={record.error} selectedIds={[vpc.id]} busy={busy} menu={rowMenu} />
        {renaming && <ResourceRenameForm key={`${renaming.collection}:${renaming.id}`} path={`${renaming.collection}/${renaming.id}`} name={renaming.name} mutation={mutation} onClose={() => setRenaming(null)} onSaved={refresh} disabled={record.loading} />}
      </section>
      <section className="network-form-card vpc-overview-details" aria-labelledby="vpc-details-heading"><h2 id="vpc-details-heading">Details</h2><VpcFacts rows={[
        ["VPC ID", vpc.id], ["IPv4 CIDR", vpc.cidr], ["DHCP dan DNS", <span key="dns" className="vpc-unavailable">Belum tersedia</span>], ["Created", <span key="created" className="vpc-unavailable">Belum tersedia</span>],
        ["Route tables", status.tables.error ? "Belum dapat dimuat" : status.tables.loading ? "Memuat…" : `${resources.tables.length} route table`], ["Security Groups", <span key="security" className="vpc-unavailable">Belum tersedia</span>], ["Network ACLs", status.nacls.error ? "Belum dapat dimuat" : status.nacls.loading ? "Memuat…" : `${resources.nacls.length} NACL`], ["Tags", <span key="tags" className="vpc-unavailable">Belum tersedia</span>],
      ]} /></section>
      <section className="network-form-card vpc-detail-resources" aria-label="Selected VPC resources">
        <div className="vpc-detail-tabs" role="tablist" aria-label="VPC detail tabs">{vpcDetailTabs.map((tab) => <button key={tab} type="button" role="tab" id={`vpc-tab-${tab}`} aria-selected={activeTab === tab} tabIndex={activeTab === tab ? 0 : -1} aria-controls="vpc-resource-panel" disabled={mutation.pending || changingTab} onClick={() => openTab(tab)} onKeyDown={(event) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const index = vpcDetailTabs.indexOf(tab);
          const next = event.key === "Home" ? 0 : event.key === "End" ? vpcDetailTabs.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + vpcDetailTabs.length) % vpcDetailTabs.length;
          const target = document.getElementById(`vpc-tab-${vpcDetailTabs[next]}`);
          target?.focus(); target?.click();
        }}>{vpcDetailLabels[tab]}</button>)}</div>
        <div id="vpc-resource-panel" role="tabpanel" aria-labelledby={`vpc-tab-${activeTab}`} className="vpc-tab-body">
          {Object.entries({ Subnets: status.subnets, "Route tables": status.tables, "Internet Gateways": status.gateways, "Network ACLs": status.nacls, Workloads: status.workloads }).map(([label, value]) => value.error && <NetworkInfo key={label} tone="error">{label}: {value.error}</NetworkInfo>)}
          {Object.keys(routes.errors).length > 0 && <NetworkInfo tone="error">Sebagian routes belum dapat dimuat. Perbarui data untuk memeriksa hubungan routing.</NetworkInfo>}
          {Object.keys(rules.errors).length > 0 && <NetworkInfo tone="error">Sebagian aturan NACL belum dapat dimuat. Jumlah aturan ditampilkan setelah data tersedia.</NetworkInfo>}
          {activeTab === "resource-map" && data.loading ? <p className="vpc-empty" role="status">Memuat resource map…</p> : <VpcDetailPanels vpc={vpc} tab={activeTab} resources={resources} routes={routes} rules={rules} status={status} selectedId={selection[activeTab]} onSelect={(resourceId) => setSelection((previous) => ({ ...previous, [activeTab]: resourceId }))} onOpen={openTab} busy={busy} menu={rowMenu} />}
        </div>
      </section>
      <footer className="network-footer"><span>1 VPC selected • {vpc.name}</span><span>NETRA • Linux networking</span></footer>
    </>}
    {deleting && <ResourceDeleteDialog resource={deleting} mutation={mutation} onClose={() => setDeleting(null)} onDeleted={async () => {
      if (deleting.collection === "vpcs") { router.replace("/VPC-lite/vpcs"); return; }
      setSelection({}); await refresh();
    }} />}
    {connection && <NetworkWorkloadDialog key={`${connection.kind}:${connection.resource.id}`} kind={connection.kind} resource={connection.resource} mutation={mutation} onClose={() => setConnection(null)} onSaved={refresh} />}
    {rowMenu.menu}
  </div>;
}
