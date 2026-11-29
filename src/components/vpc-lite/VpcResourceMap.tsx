"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FiBox, FiGlobe, FiShare2, FiShuffle } from "react-icons/fi";
import type { IconType } from "react-icons";
import type { Vpc, NetworkSubnet, RouteTable, Gateway, NetworkRoute } from "@/lib/network-contract";
import type { VpcDetailTab } from "@/lib/vpc-details";
import type { NetworkBatch } from "./useVpcDetails";
import { NetworkInfo } from "./NetworkUI";

type GraphNode = { id: string; kind: "vpc" | "subnets" | "route-tables" | "internet-gateways"; name: string; subtitle: string; icon: IconType };
type GraphEdge = { from: string; to: string; dashed: boolean };
type Line = GraphEdge & { path: string };

export default function VpcResourceMap({ vpc, subnets, tables, gateways, routes, errors, onOpen }: {
  vpc: Vpc; subnets: NetworkSubnet[]; tables: RouteTable[]; gateways: Gateway[]; routes: NetworkBatch<NetworkRoute>;
  errors: { subnets: string; tables: string; gateways: string };
  onOpen: (tab: VpcDetailTab, id?: string) => void;
}) {
  const graph = useRef<HTMLDivElement>(null);
  const [selectedId, setSelectedId] = useState(vpc.id);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const columns = useMemo<{ title: string; error?: string; nodes: GraphNode[] }[]>(() => [
    { title: "VPC", nodes: [{ id: vpc.id, kind: "vpc", name: vpc.name, subtitle: vpc.cidr, icon: FiShare2 }] },
    { title: "Subnets", error: errors.subnets, nodes: subnets.map((row) => ({ id: row.id, kind: "subnets", name: row.name, subtitle: row.cidr, icon: FiBox })) },
    { title: "Route tables", error: errors.tables, nodes: tables.map((row) => ({ id: row.id, kind: "route-tables", name: row.id, subtitle: subnets.find((subnet) => subnet.id === row.subnet_id)?.name ?? row.subnet_id, icon: FiShuffle })) },
    { title: "Network connections", error: errors.gateways, nodes: gateways.map((row) => ({ id: row.id, kind: "internet-gateways", name: row.id, subtitle: row.status, icon: FiGlobe })) },
  ], [vpc, subnets, tables, gateways, errors.subnets, errors.tables, errors.gateways]);
  const edges = useMemo<GraphEdge[]>(() => [
    ...subnets.map((row) => ({ from: vpc.id, to: row.id, dashed: false })),
    ...tables.map((row) => ({ from: row.subnet_id, to: row.id, dashed: false })),
    // The API identifies a route target as "igw", not as a gateway ID.
    // Draw that connection only when it resolves to a single gateway in this VPC.
    ...(gateways.length === 1 ? tables.filter((table) => routes.rows[`route-tables/${table.id}/routes`]?.some((route) => route.target === "igw")).map((table) => ({ from: table.id, to: gateways[0].id, dashed: true })) : []),
  ], [vpc.id, subnets, tables, gateways, routes.rows]);
  const edgeKey = JSON.stringify(edges);
  const nodeKey = JSON.stringify(columns.map((column) => column.nodes.map((node) => [node.id, node.name, node.subtitle])));
  useEffect(() => {
    const container = graph.current;
    if (!container) return;
    const currentEdges: GraphEdge[] = JSON.parse(edgeKey);
    let frame = 0;
    function measure() {
      if (!container) return;
      const bounds = container.getBoundingClientRect();
      const nodes = new Map(Array.from(container.querySelectorAll<HTMLElement>("[data-graph-node]")).map((node) => [node.dataset.graphNode!, node.getBoundingClientRect()]));
      const next = currentEdges.flatMap((edge) => {
        const from = nodes.get(edge.from), to = nodes.get(edge.to);
        if (!from || !to) return [];
        const x1 = from.right - bounds.left, y1 = from.top + from.height / 2 - bounds.top;
        const x2 = to.left - bounds.left, y2 = to.top + to.height / 2 - bounds.top;
        const middle = (x1 + x2) / 2;
        return [{ ...edge, path: `M ${x1} ${y1} H ${middle} V ${y2} H ${x2}` }];
      });
      setLines((previous) => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
    }
    const observer = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); });
    observer.observe(container);
    container.querySelectorAll("[data-graph-node]").forEach((node) => observer.observe(node));
    frame = requestAnimationFrame(measure);
    let active = true;
    void document.fonts.ready.then(() => { if (active) measure(); });
    return () => { active = false; observer.disconnect(); cancelAnimationFrame(frame); };
  }, [edgeKey, nodeKey]);
  const activeId = hoveredId ?? selectedId;
  const related = new Set([activeId, ...edges.filter((edge) => edge.from === activeId || edge.to === activeId).flatMap((edge) => [edge.from, edge.to])]);
  const selected = columns.flatMap((column) => column.nodes).find((node) => node.id === selectedId) ?? columns[0].nodes[0];
  const selectedTable = tables.find((row) => row.id === selected.id);
  const selectedRoutes = selectedTable ? routes.rows[`route-tables/${selectedTable.id}/routes`] : undefined;
  return <>
    <div className="vpc-panel-heading"><div><h2>Resource map</h2><p>Arahkan kursor untuk menyorot hubungan resource. Klik resource untuk melihat ringkasannya.</p></div></div>
    <div className="vpc-map-scroll"><div ref={graph} className="vpc-resource-map">
      <svg className="vpc-map-connections" aria-hidden="true">{lines.map((line) => <path key={`${line.from}:${line.to}`} d={line.path} className={related.has(line.from) && related.has(line.to) ? "is-related" : undefined} strokeDasharray={line.dashed ? "5 4" : undefined} />)}</svg>
      {columns.map((column) => <div className="vpc-map-column" key={column.title}><h3>{column.title}</h3><div className="vpc-map-nodes">{column.nodes.map((node) => <button key={node.id} type="button" data-graph-node={node.id} data-related={related.has(node.id)} aria-pressed={selected.id === node.id} className={`vpc-map-node${node.kind === "vpc" ? " is-vpc" : ""}`} title={`${node.name} — ${node.subtitle}`} onMouseEnter={() => setHoveredId(node.id)} onMouseLeave={() => setHoveredId(null)} onFocus={() => setHoveredId(node.id)} onBlur={() => setHoveredId(null)} onClick={() => setSelectedId(node.id)}><node.icon aria-hidden="true" /><span><strong>{node.name}</strong><small>{node.subtitle}</small></span></button>)}{!column.nodes.length && <p className="vpc-map-empty">{column.error ? "Data belum tersedia" : "Belum ada resource"}</p>}</div></div>)}
    </div></div>
    <div className="vpc-selected-summary" aria-live="polite"><div><span>Dipilih</span><strong>{selected.name}</strong></div><div><span>{selected.kind === "route-tables" ? "Routes" : "Informasi"}</span><strong>{selected.kind === "route-tables" ? routes.loading ? "Memuat…" : selectedRoutes ? selectedRoutes.map((row) => `${row.destination} → ${row.target}`).join(", ") || "Belum ada route" : "Data route belum tersedia" : selected.subtitle}</strong></div><button type="button" className="network-text-link" onClick={() => selected.kind === "vpc" ? onOpen("subnets") : onOpen(selected.kind, selected.id)}>Lihat {selected.kind === "vpc" ? "resource VPC" : "detail resource"}</button></div>
    <p className="network-muted">Garis padat: asosiasi. Garis putus-putus: route dengan target Internet Gateway.</p>
    {gateways.length > 1 && <NetworkInfo>Target igw berlaku pada VPC. Hubungan ke gateway tertentu tidak ditampilkan karena layanan tidak memberikan ID gateway pada setiap route.</NetworkInfo>}
  </>;
}
