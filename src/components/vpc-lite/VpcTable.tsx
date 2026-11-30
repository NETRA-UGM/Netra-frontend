"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FiCheckSquare, FiChevronDown, FiChevronUp, FiSearch } from "react-icons/fi";
import type { Vpc } from "@/lib/network-contract";
import type { NetworkRowMenu } from "./useNetworkRowMenu";

type SortKey = "name" | "id" | "cidr";

export default function VpcTable({ rows, query, onQueryChange, loading, error, selectedIds, onToggle, onToggleAll, menu, busy = false }: {
  rows: Vpc[]; query: string; onQueryChange: (value: string) => void; loading: boolean; error: string;
  selectedIds: string[]; onToggle?: (id: string) => void; onToggleAll?: (ids: string[]) => void;
  menu: NetworkRowMenu; busy?: boolean;
}) {
  const router = useRouter();
  const [sort, setSort] = useState<{ key: SortKey; reverse: boolean }>({ key: "name", reverse: false });
  const matches = rows.filter((row) => [row.name, row.id, row.cidr].some((value) => value.toLowerCase().includes(query.trim().toLowerCase())))
    .sort((a, b) => a[sort.key].localeCompare(b[sort.key]) * (sort.reverse ? -1 : 1));
  const allSelected = matches.length > 0 && matches.every((row) => selectedIds.includes(row.id));
  function heading(label: string, key: SortKey) {
    return <th scope="col" aria-sort={sort.key === key ? sort.reverse ? "descending" : "ascending" : "none"}><button type="button" disabled={busy} onClick={() => setSort({ key, reverse: sort.key === key && !sort.reverse })}>{label}{sort.key === key && sort.reverse ? <FiChevronUp /> : <FiChevronDown />}</button></th>;
  }
  return <>
    <label className="vpc-table-filter"><FiSearch aria-hidden="true" /><input aria-label="Filter VPCs by name, ID, or CIDR" placeholder="Filter VPCs by name, ID, or CIDR" value={query} onChange={(event) => onQueryChange(event.target.value)} /></label>
    <div className="vpc-table-scroll"><table className="vpc-table" aria-label="VPCs">
      <thead><tr><th scope="col" className="vpc-check-cell">{onToggleAll && <input type="checkbox" aria-label="Select all VPCs" checked={allSelected} disabled={loading || busy || !!error || !matches.length} onChange={() => onToggleAll(matches.map((row) => row.id))} />}</th>{heading("Name", "name")}{heading("VPC ID", "id")}<th scope="col">State</th>{heading("IPv4 CIDR", "cidr")}<th scope="col">IPv6 CIDR</th><th scope="col">Actions</th></tr></thead>
      <tbody>{!error && matches.map((row) => <tr key={row.id} data-vpc-id={row.id} data-selected={selectedIds.includes(row.id)} data-menu-open={menu.isOpen({ collection: "vpcs", ...row })} tabIndex={busy ? -1 : 0} aria-label={`View VPC ${row.name}`} onContextMenu={(event) => menu.openMenu(event, { collection: "vpcs", ...row })} onClick={(event) => {
        if (!busy && !(event.target as Element).closest("a,button,input")) router.push(`/VPC-lite/vpcs/${row.id}`);
      }} onKeyDown={(event) => {
        menu.onRowKeyDown(event, { collection: "vpcs", ...row });
        if (event.defaultPrevented) return;
        if (!busy && event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); router.push(`/VPC-lite/vpcs/${row.id}`); }
      }}>
        <td className="vpc-check-cell">{onToggle ? <input type="checkbox" aria-label={`Select VPC ${row.name}`} checked={selectedIds.includes(row.id)} disabled={busy} onChange={() => onToggle(row.id)} /> : <FiCheckSquare className="vpc-selected-icon" aria-label="Selected VPC" />}</td>
        <td><Link className="vpc-name-link" href={`/VPC-lite/vpcs/${row.id}`}>{row.name}</Link></td>
        <td><Link className="vpc-id-link" href={`/VPC-lite/vpcs/${row.id}`} title={row.id}>{row.id}</Link></td>
        <td><span className="vpc-unavailable" title="Status VPC belum disediakan layanan">—</span></td><td>{row.cidr}</td><td><span className="vpc-unavailable" title="IPv6 belum disediakan layanan">—</span></td>
        <td>{menu.button({ collection: "vpcs", ...row })}</td>
      </tr>)}
        {(error || !matches.length) && <tr><td colSpan={7} className="vpc-empty" role="status">{loading ? "Memuat VPC…" : error ? "Data VPC belum dapat dimuat. Coba perbarui data." : query ? "Tidak ada VPC yang cocok dengan pencarian." : "Belum ada VPC. Buat VPC untuk memulai."}</td></tr>}
      </tbody>
    </table></div>
  </>;
}
