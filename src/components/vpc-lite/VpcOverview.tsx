"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { FaCircleCheck } from "react-icons/fa6";
import { FiExternalLink, FiPlus, FiRotateCcw } from "react-icons/fi";

const steps = [
  ["Create VPC", "Specify the VPC name and CIDR"],
  ["Create Subnet", "Create a public or private subnet within the VPC."],
  ["Configure Route Table", "Configure network access routes as needed."],
  ["Connect Workload", "Attach the EC2-lite workload to the selected subnet."],
];

export default function VpcOverview() {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  return (
    <>
      <nav className="vpc-breadcrumb" aria-label="Breadcrumb">
        <Link href="/VPC-lite" aria-current="page">
          VPC-lite
        </Link>
      </nav>
      <div className="vpc-heading">
        <div>
          <h1>Your VPC-lite</h1>
          <p>Overview of your workloads and their status in NETRA.</p>
        </div>
        <div className="vpc-actions">
          <button
            className="vpc-button vpc-refresh"
            aria-label="Refresh page"
            title="Refresh page"
            disabled={refreshing}
            onClick={() => startTransition(() => router.refresh())}
          >
            <FiRotateCcw
              className={refreshing ? "spinning" : undefined}
              aria-hidden="true"
            />
          </button>
          <Link className="vpc-button" href="/dashboard?panel=incidents">
            AI Troubleshoot <FiExternalLink aria-hidden="true" />
          </Link>
        </div>
      </div>
      <div className="vpc-overview">
        <div className="vpc-overview-grid">
          <section
            className="vpc-card vpc-intro-card"
            aria-labelledby="vpc-intro-title"
          >
            <h2 id="vpc-intro-title">
              VPC-lite <span className="vpc-beta">Beta</span>
            </h2>
            <div className="vpc-explainer">
              <strong>What is VPC-lite?</strong>
              <p>
                VPC-lite is a NETRA feature for easily creating and managing
                virtual networks (Virtual Private Cloud). You can build a VPC,
                create public and private subnets, configure route tables, and
                connect them to EC2-lite workloads.
              </p>
            </div>
          </section>
          <section className="vpc-card" aria-labelledby="vpc-steps-title">
            <h2 id="vpc-steps-title">Usage Steps</h2>
            <ol className="vpc-steps">
              {steps.map(([title, description]) => (
                <li key={title}>
                  <FaCircleCheck aria-hidden="true" />
                  <div>
                    <strong>{title}</strong>
                    <p>{description}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
          <section
            className="vpc-card vpc-launch-card"
            aria-labelledby="vpc-launch-title"
          >
            <h2 id="vpc-launch-title">Launch VPC-lite</h2>
            <p>Create a new VPC (VPC-lite) and attach it to a subnet in your VPC.</p>
            <Link className="vpc-button vpc-create" href="/VPC-lite/create">
              <FiPlus aria-hidden="true" /> Create VPC
            </Link>
            <Link className="vpc-button" href="/VPC-lite/vpcs">
              View VPC <FiExternalLink aria-hidden="true" />
            </Link>
          </section>
        </div>
        <figure className="vpc-flow" aria-label="VPC network workflow" tabIndex={0}>
          <Image
            src="/vpc-lite/workflow.png"
            width={1541}
            height={1020}
            alt="VPC workflow: the internet connects through an Internet Gateway to a public subnet with a NAT Gateway and web-01, and a private subnet with app-01 and db-01. Security groups protect both subnets. Internal DNS resolves workload names, and route tables configure internet access."
            sizes="(max-width: 760px) 650px, (max-width: 1000px) calc(100vw - 135px), (max-width: 1740px) calc(100vw - 215px), 1462px"
            priority
          />
        </figure>
      </div>
    </>
  );
}
