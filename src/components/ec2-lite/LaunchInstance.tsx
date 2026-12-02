"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FcLinux } from "react-icons/fc";
import {
  FiCheckCircle,
  FiInfo,
  FiPlus,
  FiShare2,
  FiX,
} from "react-icons/fi";
import Ec2PageHeading from "./Ec2PageHeading";
import { useEc2Resources } from "./useEc2Resources";
import { localConfigurationIssues, type ConfigurationField as Field } from "@/lib/configuration-assistance";
import { useConfigurationAssistance } from "../configuration/useConfigurationAssistance";
import ConfigurationField from "./ConfigurationField";
import ConfigurationAssistant from "./ConfigurationAssistant";
import { nameError } from "@/lib/network-contract";

export default function LaunchInstance() {
  const { data, loading, error, reload } = useEc2Resources();
  const router = useRouter();
  const [name, setName] = useState("");
  const [vpcId, setVpcId] = useState("");
  const [subnetId, setSubnetId] = useState("");
  const [validation, setValidation] = useState(false);
  const [failure, setFailure] = useState("");
  const [pending, setPending] = useState(false);
  const [created, setCreated] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [checked, setChecked] = useState<Partial<Record<Field, boolean>>>({});
  const [reviewOpen, setReviewOpen] = useState(true);
  const [activeField, setActiveField] = useState<Field | null>(null);
  const [creationUncertain, setCreationUncertain] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const busy = useRef(false);
  const focusAssistance = useRef(false);
  const selectedVpc = data.vpcs.find((vpc) => vpc.id === vpcId);
  const subnets = data.subnets.filter((subnet) => subnet.vpc_id === vpcId);
  const selectedSubnet = subnets.find((subnet) => subnet.id === subnetId);
  const gateways = data["internet-gateways"].filter(
    (gateway) => gateway.vpc_id === vpcId,
  );
  const validName = /^[A-Za-z0-9 _.-]{1,100}$/.test(name.trim());
  const assistance = useConfigurationAssistance(vpcId, subnetId);
  const issues = [...localConfigurationIssues({ name, vpc: selectedVpc, subnet: selectedSubnet, gateways,
    checked: { name: validation || checked.name, vpc: validation || checked.vpc, subnet: validation || checked.subnet },
  }), ...assistance.issues];
  const nameIssue = issues.find((issue) => issue.field === "name");
  const vpcIssue = issues.find((issue) => issue.field === "vpc");
  const subnetIssue = issues.find((issue) => issue.field === "subnet");
  const gatewayIssue = issues.find((issue) => issue.field === "gateway");
  const assistantField = activeField ?? issues[0]?.field ?? null;
  const review = reviewOpen;
  function openAssistance(field: Field) { focusAssistance.current = true; setActiveField(field); setReviewOpen(true); }
  function checkField(field: Field) { setChecked((value) => ({ ...value, [field]: true })); }
  function applyCorrection(field: Field, value: string, previousValue: string) {
    if (pending || loading || error || creationUncertain || busy.current) return false;
    const current = field === "name" ? name : field === "vpc" ? vpcId : subnetId;
    if (current !== previousValue) return false;
    if (field === "name" && !created && !nameError(value)) setName(value);
    else if (field === "vpc" && data.vpcs.some((row) => row.id === value)) { setVpcId(value); setSubnetId(""); }
    else if (field === "subnet" && subnets.some((row) => row.id === value)) setSubnetId(value);
    else return false;
    checkField(field);
    return true;
  }

  useEffect(() => {
    if (review && focusAssistance.current && window.matchMedia("(max-width: 760px)").matches) {
      document.getElementById("configuration-assistant")?.scrollIntoView({ block: "start" });
      document.getElementById("configuration-assistant-title")?.focus({ preventScroll: true });
    }
    focusAssistance.current = false;
  }, [review, activeField]);

  async function send(path: string, body: object) {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.status === 401) router.replace("/login");
    const result = await response.json();
    if (!response.ok) {
      throw Object.assign(
        new Error(result.error ?? "Permintaan belum dapat diproses."),
        { status: response.status },
      );
    }
    return result;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || creationUncertain) return;
    setValidation(true);
    setFailure("");
    if (!validName || !selectedVpc || !selectedSubnet) {
      form.current
        ?.querySelector<HTMLElement>(
          !validName
            ? "#workload-name"
            : !selectedVpc
              ? "#workload-vpc"
              : "#workload-subnet",
        )
        ?.focus();
      return;
    }
    busy.current = true;
    setPending(true);
    let workload = created;
    try {
      if (!workload) {
        setCreationUncertain(true);
        const result = await send("/api/console/workloads", {
          name: name.trim(),
        });
        if (typeof result.id !== "string")
          throw new Error(
            "Workload mungkin sudah dibuat. Periksa daftar workload sebelum mencoba kembali.",
          );
        workload = { id: result.id, name: result.name };
        setCreated(workload);
        setReviewOpen(true);
        setCreationUncertain(false);
      }
      await send(
        `/api/console/workloads/${encodeURIComponent(workload.id)}/attach`,
        { subnet_id: subnetId },
      );
      router.push("/EC2-lite/workloads");
    } catch (cause) {
      if (
        cause instanceof Error &&
        "status" in cause &&
        typeof cause.status === "number" &&
        cause.status < 500
      ) {
        setCreationUncertain(false);
      }
      setFailure(
        cause instanceof Error
          ? cause.message
          : "Koneksi terputus. Periksa daftar workload dan coba lagi.",
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <>
      <Ec2PageHeading
        view="launch"
        title="Launch Instance"
        description="Create a new EC2-lite workload based on the NETRA standard template."
        actions={
          <>
            <Link className="ec2-button" href="/EC2-lite/workloads">
              {created ? "View workload" : "Cancel"}
            </Link>
            <button
              type="submit"
              form="launch-instance"
              className="ec2-button orange"
              disabled={pending || loading || !!error || creationUncertain}
            >
              <FiPlus />
              {pending
                ? "Launching…"
                : created
                  ? "Retry connection"
                  : "Launch Instance"}
            </button>
          </>
        }
      />
      {error && (
        <div role="alert" className="ec2-error-banner">
          {error}
          <button onClick={() => void reload()}>Coba lagi</button>
        </div>
      )}
      {failure && (
        <div role="alert" className="ec2-error-banner">
          {failure}
          <button aria-label="Tutup pesan" onClick={() => setFailure("")}>
            <FiX />
          </button>
        </div>
      )}
      {creationUncertain && !pending && (
        <div className="ec2-info" role="status">
          <FiInfo />
          <span>
            Hasil pembuatan belum dapat dipastikan.{" "}
            <Link href="/EC2-lite/workloads">Periksa daftar workload</Link>{" "}
            sebelum membuat ulang.
          </span>
        </div>
      )}
      {created && (
        <div role="status" className="ec2-info">
          <FiCheckCircle />
          <span>
            Workload <strong>{created.name}</strong> sudah dibuat. Lanjutkan
            koneksi ke subnet atau buka daftar workload.
          </span>
        </div>
      )}
      <div className={`ec2-launch-layout ${review ? "with-review" : ""}`}>
        <form
          id="launch-instance"
          ref={form}
          onSubmit={submit}
          noValidate
          className="ec2-form"
        >
          <section className="ec2-form-card">
            <h2>1. Name and Template</h2>
            <p>Specify the workload name and the template to be used.</p>
            <ConfigurationField id="workload-name" field="name" label={<>Workload name <span className="required">*</span></>} issue={nameIssue} expanded={review && activeField === "name"} onOpen={openAssistance}>
              <input
                id="workload-name"
                name="name"
                placeholder="e.g. web-01"
                autoComplete="off"
                maxLength={100}
                value={name}
                onChange={(event) => { setName(event.target.value); checkField("name"); if (nameError(event.target.value)) { setActiveField("name"); setReviewOpen(true); } }}
                onBlur={() => checkField("name")}
                readOnly={!!created}
                disabled={pending}
                aria-invalid={!!nameIssue}
                aria-describedby={nameIssue ? "workload-name-error" : undefined}
              />
            </ConfigurationField>
            <div className="ec2-field">
              <span>Template</span>
              <div className="ec2-template">
                <FcLinux aria-hidden="true" />
                <div>
                  <strong>NETRA Linux Workload</strong>
                  <small>
                    Standard Linux template for workloads connected to your VPC.
                  </small>
                </div>
              </div>
            </div>
          </section>
          <section className="ec2-form-card">
            <h2>2. Network placement</h2>
            <p>
              Select the VPC and subnet where the workload will be launched.
            </p>
            <div className="ec2-field-grid">
              <ConfigurationField id="workload-vpc" field="vpc" label="VPC" issue={vpcIssue} expanded={review && activeField === "vpc"} onOpen={openAssistance}>
                <select
                  id="workload-vpc"
                  value={vpcId}
                  disabled={pending || loading}
                  aria-invalid={!!vpcIssue}
                  aria-describedby={vpcIssue ? "workload-vpc-error" : undefined}
                  onBlur={() => checkField("vpc")}
                  onChange={(event) => {
                    checkField("vpc");
                    setVpcId(event.target.value);
                    setSubnetId("");
                  }}
                >
                  <option value="">
                    {loading
                      ? "Memuat VPC…"
                      : data.vpcs.length
                        ? "Select a VPC"
                        : "Create a VPC first"}
                  </option>
                  {data.vpcs.map((vpc) => (
                    <option key={vpc.id} value={vpc.id}>
                      {vpc.name} ({vpc.cidr})
                    </option>
                  ))}
                </select>
              </ConfigurationField>
              <ConfigurationField id="workload-subnet" field="subnet" label="Subnet" issue={subnetIssue} expanded={review && activeField === "subnet"} onOpen={openAssistance}>
                <select
                  id="workload-subnet"
                  value={subnetId}
                  disabled={pending || loading || !vpcId}
                  aria-invalid={!!subnetIssue}
                  aria-describedby={subnetIssue ? "workload-subnet-error" : undefined}
                  onBlur={() => checkField("subnet")}
                  onChange={(event) => { setSubnetId(event.target.value); checkField("subnet"); }}
                >
                  <option value="">Select a subnet</option>
                  {subnets.map((subnet) => (
                    <option key={subnet.id} value={subnet.id}>
                      {subnet.name} ({subnet.cidr})
                    </option>
                  ))}
                </select>
              </ConfigurationField>
            </div>
            {!loading &&
              !error &&
              (!data.vpcs.length || (!!vpcId && !subnets.length)) && (
                <p className="ec2-network-help">
                  Siapkan VPC dan subnet sebelum meluncurkan workload.{" "}
                  <Link href="/VPC-lite/vpcs">Kelola jaringan</Link>
                </p>
              )}
            <ConfigurationField id="workload-gateway" field="gateway" label="Internet Gateway" issue={gatewayIssue} expanded={review && activeField === "gateway"} onOpen={openAssistance}>
              <div id="workload-gateway" className="ec2-readonly" role="group" aria-label="Internet Gateway" aria-describedby={gatewayIssue ? "workload-gateway-error" : undefined}>
                <FiShare2 aria-hidden="true" />
                {gateways.length
                  ? gateways
                      .map(
                        (gateway) =>
                          `${gateway.id.slice(0, 8)} · ${gateway.status}`,
                      )
                      .join(", ")
                  : "No internet gateway in the selected VPC"}
              </div>
            </ConfigurationField>
            <div className="ec2-field"><small>
                Gateway mengikuti konfigurasi VPC.{" "}
                <Link href={vpcId ? `/VPC-lite/create?step=internet-gateways&vpc=${vpcId}` : "/VPC-lite/vpcs"}>
                  Kelola koneksi jaringan
                </Link>
              </small>
            </div>
            <div className="ec2-info">
              <FiInfo />
              <span>
                The workload will be connected to the selected subnet.
              </span>
            </div>
          </section>
          <section className="ec2-form-card">
            <h2>3. Connectivity and validation</h2>
            <p>Review connectivity settings for the workload.</p>
            <label className="ec2-health-option">
              <input type="checkbox" disabled />
              <span>
                <strong>Health check endpoint</strong>
                <small>
                  Konfigurasi health check per workload belum tersedia.
                </small>
              </span>
            </label>
            <div className="ec2-info">
              <FiInfo />
              <span>
                <strong>
                  NETRA uses a single standard workload template for EC2-lite
                </strong>
                <br />
                Workload dibuat terlebih dahulu, lalu dihubungkan ke subnet yang
                dipilih.
              </span>
            </div>
          </section>
        </form>
        {review && (
          <aside className="ec2-review">
            <section className="ec2-card">
              <h2>Ringkasan konfigurasi</h2>
              <p>Tinjau kembali pengaturan workload sebelum membuat.</p>
              <dl className="ec2-summary">
                {[
                  {
                    title: "VPC",
                    text: selectedVpc?.name ?? "Belum dipilih",
                    icon: "vpc",
                  },
                  {
                    title: "Subnet",
                    text: selectedSubnet ? `${selectedSubnet.name} (${selectedSubnet.cidr})` : "Belum dipilih",
                    icon: "subnet",
                  },
                  {
                    title: "Template",
                    text: "NETRA Linux Workload",
                    icon: "template",
                  },
                  {
                    title: "Health check",
                    text: "Belum tersedia",
                    icon: "health",
                  },
                ].map(({ title, text, icon }) => (
                  <div key={title}>
                    <dt>
                      <Image src={`/ec2-lite/assistance/${icon}.svg`} alt="" width={16} height={16} unoptimized />
                      {title}
                    </dt>
                    <dd>{text}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <ConfigurationAssistant key={assistantField ?? "general"} issues={issues} activeField={assistantField} vpc={selectedVpc} subnet={selectedSubnet} name={name} disabled={pending || loading || !!error || creationUncertain || (assistantField === "name" && !!created)} onApply={applyCorrection} onClose={() => { setReviewOpen(false); setActiveField(null); }} onSelect={openAssistance} />
          </aside>
        )}
      </div>
    </>
  );
}
