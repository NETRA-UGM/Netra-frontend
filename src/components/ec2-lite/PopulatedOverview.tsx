"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  FiBox,
  FiExternalLink,
  FiInfo,
  FiLink,
  FiMoreVertical,
  FiPauseCircle,
  FiPlay,
  FiPlus,
  FiRefreshCw,
  FiServer,
  FiSettings,
  FiShare2,
  FiX,
} from "react-icons/fi";
import type { Ec2Data } from "./useEc2Resources";
import WorkloadState from "./WorkloadState";
import Ec2PageHeading from "./Ec2PageHeading";
import { useWorkloadActions } from "./useWorkloadActions";

export default function PopulatedOverview({
  data,
  loading,
  reload,
}: {
  data: Ec2Data;
  loading: boolean;
  reload: () => Promise<void>;
}) {
  const router = useRouter();
  const [showInfo, setShowInfo] = useState(true);
  const workloadActions = useWorkloadActions(data, reload);
  const running = data.workloads.filter(
    (row) => row.status.toLowerCase() === "running",
  ).length;
  const cards = [
    {
      label: "Workloads",
      value: data.workloads.length,
      Icon: FiServer,
      href: "/EC2-lite/workloads",
      active: true,
    },
    {
      label: "Running",
      value: running,
      Icon: FiPlay,
      href: "/EC2-lite/workloads?state=running",
    },
    {
      label: "Stopped",
      value: data.workloads.filter(
        (row) => row.status.toLowerCase() === "stopped",
      ).length,
      Icon: FiPauseCircle,
      href: "/EC2-lite/workloads?state=stopped",
    },
    {
      label: "Detached",
      value: data.workloads.filter(
        (row) => row.status.toLowerCase() === "detached",
      ).length,
      Icon: FiLink,
      href: "/EC2-lite/workloads?state=detached",
    },
    {
      label: "VPCs",
      value: data.vpcs.length,
      Icon: FiShare2,
      href: "/VPC-lite/vpcs",
    },
    {
      label: "Subnets",
      value: data.subnets.length,
      Icon: FiBox,
      href: "/VPC-lite/subnets",
    },
  ];
  const facts = [
    ["Platform", "NETRA"],
    ["Deployment", "—"],
    ["Region", "—"],
    ["Total VPC", String(data.vpcs.length)],
    ["Total Workload", String(data.workloads.length)],
    ["Default Template", "NETRA Linux Workload"],
  ];

  return (
    <>
      <Ec2PageHeading
        title="Your EC2-lite"
        count={`(${running}/${data.workloads.length})`}
        countLabel="Running / total workloads"
        description="Overview of your workloads and their status in NETRA."
        actions={
          <>
            <Link className="ec2-button" href="/dashboard?panel=incidents">
              AI Troubleshoot <FiExternalLink />
            </Link>
            <button
              className="ec2-button refresh-button"
              onClick={() => void reload()}
              disabled={loading}
              aria-label="Refresh EC2 resources"
            >
              <FiRefreshCw className={loading ? "spinning" : ""} />
            </button>
            <Link
              className="ec2-button refresh-button"
              href="/dashboard?panel=settings"
              aria-label="EC2 settings"
            >
              <FiSettings />
            </Link>
          </>
        }
      />
      <div className="ec2-resource-layout">
        <section className="ec2-resource-panel">
          <h2>Resources</h2>
          <p>You are using the following EC2-lite resources in NETRA.</p>
          <div className="ec2-resource-grid">
            {cards.map(({ label, value, Icon, href, active }) => (
              <Link
                className={`ec2-resource-stat ${active ? "active" : ""}`}
                key={label}
                href={href}
              >
                <Icon aria-hidden="true" />
                <span>{label}</span>
                <strong>{value}</strong>
              </Link>
            ))}
          </div>
          {showInfo && (
            <div className="ec2-info ec2-resource-note">
              <FiInfo />
              <span>
                Workload di NETRA menggunakan template Linux standar dan dapat
                dihubungkan ke subnet pada VPC.
              </span>
              <button
                className="icon-button"
                aria-label="Dismiss workload information"
                onClick={() => setShowInfo(false)}
              >
                <FiX />
              </button>
            </div>
          )}
          <div className="ec2-resource-lower">
            <section className="ec2-card ec2-launch-card">
              <h3>Launch workload</h3>
              <p>
                Create a new EC2-lite workload using the standard NETRA Linux
                template.
              </p>
              <Link className="ec2-button orange" href="/EC2-lite/launch">
                <FiPlus />
                Create Workload
              </Link>
              <Link className="ec2-button" href="/EC2-lite/workloads">
                View Workloads <FiExternalLink />
              </Link>
            </section>
            <section className="ec2-card">
              <header className="ec2-widget-heading">
                <h3>Service health</h3>
                <button
                  className="ec2-small-refresh"
                  aria-label="Refresh service data"
                  disabled={loading}
                  onClick={() => void reload()}
                >
                  <FiRefreshCw />
                </button>
              </header>
              {[
                "EC2-lite (Workload Service)",
                "VPC-lite (Networking)",
                "AI Troubleshooter",
              ].map((name) => (
                <div className="ec2-service-row" key={name}>
                  <span>
                    <FiInfo />
                    {name}
                  </span>
                  <span className="ec2-unavailable">—</span>
                </div>
              ))}
              <p className="ec2-service-note">
                Status kesehatan layanan belum tersedia.
              </p>
            </section>
          </div>
        </section>
        <section className="ec2-account-panel">
          <header className="ec2-widget-heading">
            <h2>Account information</h2>
            <button
              className="ec2-small-refresh"
              disabled={loading}
              aria-label="Refresh account data"
              onClick={() => void reload()}
            >
              <FiRefreshCw />
            </button>
          </header>
          <dl>
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
      <section className="ec2-recent-panel">
        <header className="ec2-widget-heading">
          <h2>Recent workloads</h2>
          <Link href="/EC2-lite/workloads">View all workloads</Link>
        </header>
        <div className="ec2-table-scroll">
          <table className="ec2-recent-table">
            <thead>
              <tr>
                {[
                  "Name",
                  "VPC",
                  "Subnet",
                  "Private IP",
                  "Status",
                  "Last check",
                ].map((column) => (
                  <th key={column}>{column}</th>
                ))}
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.workloads.slice(0, 3).map((row) => {
                const subnet = data.subnets.find(
                  (item) => item.id === row.subnet_id,
                );
                const vpc = data.vpcs.find(
                  (item) => item.id === subnet?.vpc_id,
                );
                return (
                  <tr
                    key={row.id}
                    tabIndex={0}
                    aria-label={`View workload ${row.name}`}
                    onClick={(event) => { if (!(event.target as Element).closest("a,button,input")) router.push(`/EC2-lite/workloads/${encodeURIComponent(row.id)}`); }}
                    onContextMenu={(event) => workloadActions.openMenu(event, row.id)}
                    onKeyDown={(event) => {
                      workloadActions.onRowKeyDown(event, row.id);
                      if (!event.defaultPrevented && event.target === event.currentTarget && ["Enter", " "].includes(event.key)) { event.preventDefault(); router.push(`/EC2-lite/workloads/${encodeURIComponent(row.id)}`); }
                    }}
                  >
                    <td>
                      <FiServer />
                      <Link href={`/EC2-lite/workloads/${encodeURIComponent(row.id)}`}>
                        {row.name}
                      </Link>
                    </td>
                    <td>{vpc?.name ?? "—"}</td>
                    <td>{subnet?.name ?? "—"}</td>
                    <td>{row.ip ?? "—"}</td>
                    <td>
                      <WorkloadState status={row.status} />
                    </td>
                    <td>—</td>
                    <td>
                      <button
                        className="icon-button"
                        aria-label={`Actions for ${row.name}`}
                        aria-haspopup="menu"
                        aria-expanded={workloadActions.menuId === row.id}
                        onClick={(event) => workloadActions.openMenu(event, row.id)}
                      >
                        <FiMoreVertical />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      {workloadActions.actions}
    </>
  );
}
