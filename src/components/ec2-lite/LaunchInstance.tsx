"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FcLinux } from "react-icons/fc";
import {
  FiActivity,
  FiArrowRight,
  FiCheckCircle,
  FiInfo,
  FiMessageCircle,
  FiPlus,
  FiServer,
  FiShare2,
  FiX,
} from "react-icons/fi";
import Ec2PageHeading from "./Ec2PageHeading";
import { useEc2Resources } from "./useEc2Resources";

const help = [
  [
    "Subnet mana yang cocok?",
    "Pilih subnet public untuk workload yang memerlukan jalur internet melalui gateway dan route table. Gunakan subnet private untuk komunikasi internal sesuai aturan jaringan.",
  ],
  [
    "Apa perbedaan public dan private subnet?",
    "Subnet public digunakan untuk resource yang memerlukan akses jaringan luar. Subnet private digunakan untuk resource internal. Konektivitas tetap bergantung pada route table dan aturan jaringan.",
  ],
  [
    "Kenapa workload saya tidak bisa akses internet?",
    "Periksa hubungan workload ke subnet, internet gateway, route table, serta Network ACL. Buka AI Troubleshooter untuk melihat insiden yang tercatat.",
  ],
];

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
  const [helpIndex, setHelpIndex] = useState<number | null>(null);
  const [creationUncertain, setCreationUncertain] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const busy = useRef(false);
  const selectedVpc = data.vpcs.find((vpc) => vpc.id === vpcId);
  const subnets = data.subnets.filter((subnet) => subnet.vpc_id === vpcId);
  const selectedSubnet = subnets.find((subnet) => subnet.id === subnetId);
  const gateways = data["internet-gateways"].filter(
    (gateway) => gateway.vpc_id === vpcId,
  );
  const validName = /^[A-Za-z0-9 _.-]{1,100}$/.test(name.trim());
  const nameError = validation && !validName;
  const vpcError = validation && !selectedVpc;
  const subnetError = validation && !selectedSubnet;
  const review = validation || !!created;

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
            <label className="ec2-field" htmlFor="workload-name">
              <span>
                Workload name <span className="required">*</span>
              </span>
              <input
                id="workload-name"
                name="name"
                placeholder="e.g. web-01"
                autoComplete="off"
                maxLength={100}
                value={name}
                onChange={(event) => setName(event.target.value)}
                readOnly={!!created}
                disabled={pending}
                aria-invalid={nameError}
                aria-describedby={nameError ? "name-error" : undefined}
              />
            </label>
            {nameError && (
              <p id="name-error" className="ec2-field-error">
                Gunakan 1–100 karakter berupa huruf, angka, spasi, titik, garis
                bawah, atau tanda hubung.
              </p>
            )}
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
              <label className="ec2-field" htmlFor="workload-vpc">
                VPC
                <select
                  id="workload-vpc"
                  value={vpcId}
                  disabled={pending || loading}
                  aria-invalid={vpcError}
                  aria-describedby={vpcError ? "vpc-error" : undefined}
                  onChange={(event) => {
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
                {vpcError && (
                  <span id="vpc-error" className="ec2-field-error">
                    Pilih VPC yang tersedia.
                  </span>
                )}
              </label>
              <label className="ec2-field" htmlFor="workload-subnet">
                Subnet
                <select
                  id="workload-subnet"
                  value={subnetId}
                  disabled={pending || loading || !vpcId}
                  aria-invalid={subnetError}
                  aria-describedby={subnetError ? "subnet-error" : undefined}
                  onChange={(event) => setSubnetId(event.target.value)}
                >
                  <option value="">Select a subnet</option>
                  {subnets.map((subnet) => (
                    <option key={subnet.id} value={subnet.id}>
                      {subnet.name} ({subnet.cidr})
                    </option>
                  ))}
                </select>
                {subnetError && (
                  <span id="subnet-error" className="ec2-field-error">
                    Pilih subnet dalam VPC tersebut.
                  </span>
                )}
              </label>
            </div>
            {!loading &&
              !error &&
              (!data.vpcs.length || (!!vpcId && !subnets.length)) && (
                <p className="ec2-network-help">
                  Siapkan VPC dan subnet sebelum meluncurkan workload.{" "}
                  <Link href="/VPC-lite/vpcs">Kelola jaringan</Link>
                </p>
              )}
            <div className="ec2-field">
              <span>Internet Gateway</span>
              <div className="ec2-readonly">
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
              <small>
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
                    Icon: FiShare2,
                  },
                  {
                    title: "Subnet",
                    text: selectedSubnet?.name ?? "Belum dipilih",
                    Icon: FiShare2,
                  },
                  {
                    title: "Template",
                    text: "NETRA Linux Workload",
                    Icon: FiServer,
                  },
                  {
                    title: "Health check",
                    text: "Belum tersedia",
                    Icon: FiActivity,
                  },
                ].map(({ title, text, Icon }) => (
                  <div key={title}>
                    <dt>
                      <Icon />
                      {title}
                    </dt>
                    <dd>{text}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section className="ec2-card ec2-help">
              <h2>Configuration help</h2>
              <div className="ec2-help-body">
                <strong>Butuh bantuan membuat workload?</strong>
                <p>Panduan VPC, subnet, dan konektivitas.</p>
                {help.map(([question], index) => (
                  <button
                    type="button"
                    key={question}
                    aria-expanded={helpIndex === index}
                    onClick={() =>
                      setHelpIndex(helpIndex === index ? null : index)
                    }
                  >
                    <FiMessageCircle />
                    <span>{question}</span>
                    <FiArrowRight />
                  </button>
                ))}
                {helpIndex !== null && (
                  <p role="status" className="ec2-help-answer">
                    {help[helpIndex][1]}
                  </p>
                )}
              </div>
            </section>
          </aside>
        )}
      </div>
    </>
  );
}
