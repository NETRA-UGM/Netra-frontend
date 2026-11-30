"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  FiChevronDown,
  FiChevronUp,
  FiExternalLink,
  FiMoreHorizontal,
  FiPlus,
  FiRefreshCw,
  FiSearch,
  FiTrash2,
  FiX,
} from "react-icons/fi";
import type { Workload } from "@/lib/dashboard";
import Ec2PageHeading from "./Ec2PageHeading";
import WorkloadDetails from "./WorkloadDetails";
import WorkloadState from "./WorkloadState";
import { useEc2Resources } from "./useEc2Resources";
import { useWorkloadActions } from "./useWorkloadActions";

const sortableColumns = [
  { label: "Name", key: "name" },
  { label: "Instance ID", key: "id" },
  { label: "State", key: "status" },
] as const;
type SortKey = "name" | "id" | "status" | "ip";

export default function Workloads({
  initialQuery = "",
  initialState = "",
  workloadId,
}: {
  initialQuery?: string;
  initialState?: string;
  workloadId?: string;
}) {
  const router = useRouter();
  const { data, loading, error, reload } = useEc2Resources();
  const workloadActions = useWorkloadActions(data, reload, (id) => {
    if (id === workloadId) router.replace("/EC2-lite/workloads");
  });
  const [filter, setFilter] = useState(initialQuery);
  const [state, setState] = useState(initialState);
  const [selected, setSelected] = useState<string[]>(() => workloadId ? [workloadId] : []);
  const [sort, setSort] = useState<{ key: SortKey; reverse: boolean }>({
    key: "name",
    reverse: false,
  });
  const detail = data.workloads.find((row) => row.id === workloadId);
  const selectedIds = new Set(
    selected.filter((id) => data.workloads.some((row) => row.id === id)),
  );
  const rows = data.workloads
    .filter(
      (row) =>
        (!state || row.status.toLowerCase() === state.toLowerCase()) &&
        [row.name, row.id, row.ip, row.status].some((value) =>
          value?.toLowerCase().includes(filter.toLowerCase()),
        ),
    )
    .sort(
      (a, b) =>
        (sort.reverse ? -1 : 1) *
        (a[sort.key] ?? "").localeCompare(b[sort.key] ?? ""),
    );
  const allSelected =
    rows.length > 0 && rows.every((row) => selectedIds.has(row.id));
  const someSelected = rows.some((row) => selectedIds.has(row.id));
  const populated = data.workloads.length > 0;

  function toggle(id: string) {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  }
  function toggleVisible() {
    const visibleIds = new Set(rows.map((row) => row.id));
    setSelected((current) =>
      allSelected
        ? current.filter((id) => !visibleIds.has(id))
        : [...new Set([...current, ...visibleIds])],
    );
  }
  function sortColumn(key: SortKey) {
    setSort((current) => ({
      key,
      reverse: current.key === key && !current.reverse,
    }));
  }
  function sortHeader(label: string, key: SortKey) {
    const Icon = sort.key === key && sort.reverse ? FiChevronUp : FiChevronDown;
    return (
      <th
        key={key}
        scope="col"
        aria-sort={
          sort.key === key
            ? sort.reverse
              ? "descending"
              : "ascending"
            : undefined
        }
      >
        <button
          type="button"
          onClick={() => sortColumn(key)}
          aria-label={`Sort by ${label}`}
        >
          {label}
          <Icon aria-hidden="true" />
        </button>
      </th>
    );
  }
  function renderRow(row: Workload) {
    return (
      <tr
        key={row.id}
        data-selected={selectedIds.has(row.id)}
        tabIndex={0}
        aria-label={`View workload ${row.name}`}
        onClick={(event) => {
          if (!(event.target as Element).closest("a,button,input")) router.push(`/EC2-lite/workloads/${encodeURIComponent(row.id)}`);
        }}
        onContextMenu={(event) => {
          if (!selectedIds.has(row.id)) setSelected([row.id]);
          workloadActions.openMenu(event, row.id);
        }}
        onKeyDown={(event) => {
          workloadActions.onRowKeyDown(event, row.id);
          if (!event.defaultPrevented && event.target === event.currentTarget && ["Enter", " "].includes(event.key)) { event.preventDefault(); router.push(`/EC2-lite/workloads/${encodeURIComponent(row.id)}`); }
        }}
      >
        <td>
          <input
            type="checkbox"
            aria-label={`Select ${row.name}`}
            checked={selectedIds.has(row.id)}
            onChange={() => toggle(row.id)}
          />
        </td>
        <td>
          <Link className="ec2-name-link" href={`/EC2-lite/workloads/${encodeURIComponent(row.id)}`}>
            {row.name}
          </Link>
        </td>
        <td>
          <Link
            className="ec2-id-link"
            title={row.id}
            href={`/EC2-lite/workloads/${encodeURIComponent(row.id)}`}
          >
            {row.id}
          </Link>
        </td>
        <td>
          <WorkloadState status={row.status} />
        </td>
        <td>—</td>
        <td>{row.ip ?? "—"}</td>
        <td>—</td>
        <td>—</td>
        <td>
          <button
            className="icon-button"
            aria-label={`Actions for ${row.name}`}
            aria-haspopup="menu"
            aria-expanded={workloadActions.menuId === row.id}
            onClick={(event) => workloadActions.openMenu(event, row.id)}
          >
            <FiMoreHorizontal />
          </button>
        </td>
      </tr>
    );
  }

  return (
    <div className={workloadId ? "ec2-workload-detail-page" : undefined}>
      <Ec2PageHeading
        view="workloads"
        title={workloadId ? detail?.name ?? "Workload details" : populated ? "Your Workload" : "Workload"}
        workloadName={workloadId ? detail?.name ?? "Details" : undefined}
        badge={detail ? <WorkloadState status={detail.status} /> : undefined}
        count={
          populated && !workloadId
            ? `(${selectedIds.size}/${data.workloads.length})`
            : undefined
        }
        countLabel="Selected / total workloads"
        description={workloadId ? detail?.id ?? workloadId : "Overview of your workloads and their status in NETRA."}
        actions={
          <>
            <button
              className="ec2-button refresh-button"
              aria-label="Refresh workloads"
              onClick={() => void reload()}
              disabled={loading}
            >
              <FiRefreshCw className={loading ? "spinning" : ""} />
            </button>
            <Link className="ec2-button" href="/dashboard?panel=incidents">
              AI Troubleshoot <FiExternalLink />
            </Link>
            {workloadId ? (
              <button
                type="button"
                className="ec2-button ec2-delete-workload"
                disabled={loading || !!error || !detail}
                onClick={() => { if (detail) workloadActions.deleteWorkload(detail); }}
              >
                <FiTrash2 />
                Delete Workload
              </button>
            ) : populated && (
              <Link className="ec2-button orange" href="/EC2-lite/launch">
                <FiPlus />
                Create Workload
              </Link>
            )}
          </>
        }
      />
      {workloadId && !loading && !error && !detail ? (
        <section className="ec2-workloads-panel ec2-missing-workload" role="status">
          <h2>Workload not found</h2>
          <p>Workload ini sudah dihapus atau tidak tersedia untuk akun kamu.</p>
          <Link className="ec2-button" href="/EC2-lite/workloads">View all workloads</Link>
        </section>
      ) : (
      <section className="ec2-workloads-panel" aria-label="Workloads">
        <label className="ec2-filter">
          <FiSearch aria-hidden="true" />
          <input
            aria-label="Filter workloads"
            placeholder="Filter workloads by name, ID, IP, or state"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          />
        </label>
        {state && (
          <button
            className="ec2-state-filter"
            type="button"
            onClick={() => setState("")}
          >
            State: {state}
            <FiX aria-hidden="true" />
            <span className="sr-only">Clear status filter</span>
          </button>
        )}
        <div className="ec2-table-scroll">
          <table className="ec2-table ec2-populated-table">
            <thead>
              <tr>
                <th scope="col">
                  <input
                    type="checkbox"
                    aria-label="Select all workloads"
                    checked={allSelected}
                    disabled={!rows.length || loading || !!error}
                    ref={(node) => {
                      if (node)
                        node.indeterminate = someSelected && !allSelected;
                    }}
                    onChange={toggleVisible}
                  />
                </th>
                {sortableColumns.map(({ label, key }) =>
                  sortHeader(label, key),
                )}
                <th scope="col">IPv4 DNS</th>
                {sortHeader("IPv4 Address", "ip")}
                <th scope="col">Elastic IP</th>
                <th scope="col">IPv6 CIDR</th>
                <th scope="col">More</th>
              </tr>
            </thead>
            <tbody>{!loading && !error && rows.map(renderRow)}</tbody>
          </table>
        </div>
        {loading ? (
          <div className="ec2-empty" role="status">
            Memuat workload…
          </div>
        ) : error ? (
          <div className="ec2-empty" role="alert">
            <strong>Data belum dapat dimuat</strong>
            <p>{error}</p>
            <button className="ec2-button" onClick={() => void reload()}>
              Coba lagi
            </button>
          </div>
        ) : (
          rows.length === 0 && (
            <div className="ec2-empty">
              <strong>
                {populated ? "No matching instances" : "No instances"}
              </strong>
              <p>
                {populated
                  ? "Try a different workload name, ID, IP, or state."
                  : "You do not have any instances in this region"}
              </p>
              <Link className="ec2-button orange" href="/EC2-lite/launch">
                <FiPlus />
                Launch instance
              </Link>
            </div>
          )
        )}
      </section>
      )}
      {detail && !error && (
        <WorkloadDetails workload={detail} data={data} refreshing={loading} />
      )}
      <footer className="ec2-footer">
        <span>
          {selectedIds.size} workload selected · Showing {rows.length} of{" "}
          {data.workloads.length}
        </span>
        <span>NETRA · EC2-lite</span>
      </footer>
      {workloadActions.actions}
    </div>
  );
}
