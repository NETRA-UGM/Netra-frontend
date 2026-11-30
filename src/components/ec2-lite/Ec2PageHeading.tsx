import Link from "next/link";
import type { ReactNode } from "react";
import { FiChevronRight } from "react-icons/fi";

export default function Ec2PageHeading({
  title,
  description,
  actions,
  view,
  count,
  countLabel,
  workloadName,
  badge,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
  view?: "workloads" | "launch";
  count?: string;
  countLabel?: string;
  workloadName?: string;
  badge?: ReactNode;
}) {
  return (
    <>
      <nav className="ec2-breadcrumb" aria-label="Breadcrumb">
        <Link href="/EC2-lite">EC2-lite</Link>
        {view && (
          <>
            <FiChevronRight />
            <Link href="/EC2-lite/workloads">Workload</Link>
          </>
        )}
        {view === "launch" && (
          <>
            <FiChevronRight />
            <span aria-current="page">Launch Instance</span>
          </>
        )}
        {workloadName && (
          <>
            <FiChevronRight />
            <span aria-current="page">{workloadName}</span>
          </>
        )}
      </nav>
      <div className="ec2-heading">
        <div className={workloadName ? "ec2-workload-heading" : undefined}>
          <h1>
            {title}
            {count && (
              <span className="ec2-heading-count" title={countLabel}>
                {count}
              </span>
            )}
            {badge}
          </h1>
          <p>{description}</p>
        </div>
        <div className="ec2-actions">{actions}</div>
      </div>
    </>
  );
}
