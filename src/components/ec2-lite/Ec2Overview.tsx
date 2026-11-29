"use client";

import Image from "next/image";
import Link from "next/link";
import {
  FiCheckCircle,
  FiExternalLink,
  FiPlus,
  FiRefreshCw,
} from "react-icons/fi";
import Ec2PageHeading from "./Ec2PageHeading";
import PopulatedOverview from "./PopulatedOverview";
import { useEc2Resources } from "./useEc2Resources";

const steps = [
  ["Name your workload", "Enter a name for the standard Linux workload."],
  [
    "Choose network placement",
    "Select an existing VPC and a subnet for the workload.",
  ],
  ["Launch instance", "Review your configuration and launch the workload."],
  [
    "View your workload",
    "Open Workloads to see its status and assigned IP address.",
  ],
];

export default function Ec2Overview() {
  const { data, loading, error, reload } = useEc2Resources();
  if (error) {
    return (
      <>
        <Ec2PageHeading
          title="Your EC2-lite"
          description="Overview of your workloads and their status in NETRA."
        />
        <div className="ec2-empty" role="alert">
          <strong>Data belum dapat dimuat</strong>
          <p>{error}</p>
          <button className="ec2-button" onClick={() => void reload()}>
            Coba lagi
          </button>
        </div>
      </>
    );
  }
  if (data.workloads.length) {
    return <PopulatedOverview data={data} loading={loading} reload={reload} />;
  }
  if (loading) {
    return (
      <>
        <Ec2PageHeading
          title="Your EC2-lite"
          description="Overview of your workloads and their status in NETRA."
        />
        <div className="ec2-empty" role="status">
          Memuat resource EC2-lite…
        </div>
      </>
    );
  }
  return (
    <>
      <Ec2PageHeading
        title="Your EC2-lite"
        description="Overview of your workloads and their status in NETRA."
        actions={
          <>
            <button
              className="ec2-button refresh-button"
              aria-label="Refresh page"
              onClick={() => void reload()}
            >
              <FiRefreshCw />
            </button>
            <Link className="ec2-button" href="/dashboard?panel=incidents">
              AI Troubleshoot <FiExternalLink />
            </Link>
          </>
        }
      />
      <div className="ec2-overview-grid">
        <section className="ec2-card">
          <h2>
            EC2-lite <span className="ec2-beta">Beta</span>
          </h2>
          <div className="ec2-explainer">
            <strong>What is EC2-lite?</strong>
            <p>
              EC2-lite lets you create and manage Linux workloads in NETRA.
              Connect workloads to public or private subnets in your VPC and
              manage their network connectivity.
            </p>
          </div>
        </section>
        <section className="ec2-card">
          <h2>Usage Steps</h2>
          <ol className="ec2-steps">
            {steps.map(([title, text]) => (
              <li key={title}>
                <FiCheckCircle aria-hidden="true" />
                <div>
                  <strong>{title}</strong>
                  <p>{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
        <section className="ec2-card ec2-launch-card">
          <h2>Launch EC2</h2>
          <p>
            Launch your first EC2-lite instance using NETRA’s standard Linux
            template.
          </p>
          <Link className="ec2-button orange" href="/EC2-lite/launch">
            <FiPlus />
            Create Workload
          </Link>
          <Link className="ec2-button" href="/EC2-lite/workloads">
            View EC2 <FiExternalLink />
          </Link>
        </section>
      </div>
      <figure className="ec2-flow">
        <Image
          src="/ec2-lite/workflow.png"
          width={1231}
          height={813}
          alt="EC2-lite workflow: create a workload, connect it to a public or private subnet inside a VPC, and manage its connectivity."
          priority
        />
      </figure>
    </>
  );
}
