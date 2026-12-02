"use client";

import { subnetAllocation } from "@/lib/subnet-allocation";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { FiCheck, FiChevronDown, FiInfo, FiMessageCircle, FiPlus } from "react-icons/fi";
import { networkSteps, nameError, cidrError, subnetCidrError, type NetworkStep, type Vpc, type NetworkSubnet, type Gateway, type FieldErrors } from "@/lib/network-contract";
import { NetworkField, NetworkSelect, NetworkHeading, NetworkHelp, NetworkInfo, NetworkSummary } from "./NetworkUI";
import { useNetworkResources } from "./useNetworkResources";
import { useNetworkMutation } from "./useNetworkMutation";
import RouteConfiguration from "./RouteConfiguration";
import NaclConfiguration from "./NaclConfiguration";
import { ResourceAssistanceProvider } from "../configuration/ResourceAssistance";

const steps: Record<NetworkStep, { label: string; section: string; title: string }> = {
  vpc: { label: "VPC Settings", section: "VPC Configuration", title: "Your VPC-lite" },
  subnets: { label: "Create Subnet", section: "Subnet Configuration", title: "Create Subnets" },
  "route-tables": { label: "Route Tables", section: "Route Table Configuration", title: "Configure Route Table" },
  "internet-gateways": { label: "Internet Gateway", section: "Internet Gateway Configuration", title: "Create Internet Gateway" },
  nacls: { label: "Network ACL", section: "NACL Configuration", title: "Configure Network ACL" },
  tags: { label: "Tags", section: "Tags Configuration", title: "Tags" },
};

export default function VpcBuilder({ step, initialVpcId, initialTargetId }: { step: NetworkStep; initialVpcId: string; initialTargetId: string }) {
  const router = useRouter();
  const data = useNetworkResources();
  const mutation = useNetworkMutation();
  const vpcId = initialVpcId;
  const [navigating, startNavigation] = useTransition();
  const [createdVpc, setCreatedVpc] = useState<Vpc | null>(null);
  const [name, setName] = useState("");
  const [cidr, setCidr] = useState("");
  const [mode, setMode] = useState<"only" | "more">("more");
  const [subnetName, setSubnetName] = useState("");
  const [subnetCidr, setSubnetCidr] = useState("");
  const [subnetType, setSubnetType] = useState<"public" | "private">("public");
  const [cidrTouched, setCidrTouched] = useState(false);
  const [aiNotice, setAiNotice] = useState("");
  const [recentSubnet, setRecentSubnet] = useState<NetworkSubnet | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [completed, setCompleted] = useState<Partial<Record<NetworkStep, boolean>>>({});
  const vpcs = createdVpc && !data.vpcs.rows.some((row) => row.id === createdVpc.id) ? [...data.vpcs.rows, createdVpc] : data.vpcs.rows;
  const vpc = vpcs.find((row) => row.id === vpcId);
  const subnets = data.subnets.rows.filter((row) => row.vpc_id === vpc?.id);
  const tables = data.tables.rows.filter((row) => row.vpc_id === vpc?.id);
  const gateways = data.gateways.rows.filter((row) => row.vpc_id === vpc?.id);
  const nacls = data.nacls.rows.filter((row) => subnets.some((subnet) => subnet.id === row.subnet_id));
  const disabled = mutation.pending || mutation.uncertain || navigating;
  const canSelect = !disabled && !data.vpcs.loading && !data.vpcs.error;
  const cidrIssue = mutation.fields.cidr || (cidrTouched && vpc ? subnetCidrError(subnetCidr.trim(), vpc.cidr, subnets) : "");
  const subnetError = cidrIssue && vpc && !data.subnets.loading && !data.subnets.error && subnetAllocation(vpc.cidr, subnets, subnetCidr).status === "full"
    ? `Seluruh rentang ${vpc.cidr} sudah digunakan. Tidak ada CIDR kosong untuk subnet baru di VPC ini.`
    : cidrIssue;
  const nextStep = networkSteps[networkSteps.indexOf(step) + 1];
  function href(target: NetworkStep, selectedId = vpcId) {
    const query = new URLSearchParams({ step: target });
    if (selectedId) query.set("vpc", selectedId);
    return `/VPC-lite/create?${query}`;
  }
  function navigate(target: NetworkStep, selectedId = vpcId) {
    if (mutation.pending) return;
    mutation.clear();
    startNavigation(() => router.push(href(target, selectedId), { scroll: false }));
  }
  function selectVpc(value: string) {
    setAiNotice("");
    setRecentSubnet(null); setCompleted({}); setCidrTouched(!!subnetCidr.trim()); mutation.clear();
    startNavigation(() => router.replace(href(step, value), { scroll: false }));
  }
  function applySubnetCorrection(value: string) {
    if (disabled || data.subnets.loading || data.subnets.error || data.vpcs.loading || data.vpcs.error) return false;
    if (!vpc || subnetCidrError(value, vpc.cidr, subnets)) return false;
    setSubnetCidr(value); setCidrTouched(true); setRecentSubnet(null);
    mutation.revalidate({ name: nameError(subnetName) });
    setAiNotice(`AI memperbaiki CIDR menjadi ${value}.`);
    return true;
  }
  function returnToFirstStep() {
    if (mutation.pending || navigating) return;
    mutation.clear();
    startNavigation(() => router.replace(href("vpc"), { scroll: true }));
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }
  async function refresh() {
    await data.reload();
    setRefreshKey((previous) => previous + 1);
    // Keep an ambiguous mutation blocked until its resources can be reviewed.
    if (!mutation.uncertain) mutation.clear();
  }
  async function createVpc(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || data.vpcs.loading || data.vpcs.error) return;
    const fields: FieldErrors = {};
    if (nameError(name)) fields.name = nameError(name);
    if (cidrError(cidr.trim())) fields.cidr = cidrError(cidr.trim());
    if (Object.keys(fields).length) { mutation.invalid(fields); return; }
    await mutation.run<Vpc>("vpcs", "POST", { name: name.trim(), cidr: cidr.trim() }, "VPC berhasil dibuat. Lanjutkan konfigurasi resource yang dibutuhkan.", async (row) => {
      setCreatedVpc(row); setCompleted({ vpc: true });
      await data.reload();
      if (mode === "only") router.push(`/VPC-lite/vpcs?vpc=${row.id}`);
      else router.push(href("subnets", row.id), { scroll: false });
    });
  }
  async function createSubnet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!vpc || disabled || data.vpcs.error || data.subnets.loading || data.subnets.error) return;
    const fields: FieldErrors = {};
    if (nameError(subnetName)) fields.name = nameError(subnetName);
    const rangeError = subnetCidrError(subnetCidr.trim(), vpc.cidr, subnets);
    if (rangeError) fields.cidr = rangeError;
    if (Object.keys(fields).length) { setCidrTouched(true); mutation.invalid(fields); return; }
    await mutation.run<NetworkSubnet>("subnets", "POST", { vpc_id: vpc.id, name: subnetName.trim(), cidr: subnetCidr.trim(), type: subnetType }, "Subnet berhasil dibuat. Kamu bisa menambah subnet lain atau melanjutkan ke route table.", async (row) => {
      setRecentSubnet(row); setSubnetName(""); setSubnetCidr(""); setCidrTouched(false);
      setCompleted((previous) => ({ ...previous, subnets: true })); await data.reload();
    });
  }
  async function createGateway(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!vpc || disabled || data.vpcs.error || data.gateways.loading || data.gateways.error || gateways.length) return;
    await mutation.run<Gateway>("internet-gateways", "POST", { vpc_id: vpc.id }, "Internet gateway berhasil dibuat. Periksa routes untuk mengatur jalur internet.", async () => {
      setCompleted((previous) => ({ ...previous, "internet-gateways": true })); await data.reload();
    });
  }
  const vpcSelector = <NetworkField onApply={selectVpc} id="selected-vpc" label="VPC" required error={mutation.fields.vpc_id || (!!vpcId && !vpc && !data.vpcs.loading && !data.vpcs.error ? "VPC ini sudah tidak tersedia. Pilih VPC kembali." : undefined)} hint="Resource berikutnya mengikuti VPC yang dipilih.">
    <NetworkSelect id="selected-vpc" value={vpc?.id ?? ""} disabled={!canSelect} onChange={(event) => selectVpc(event.target.value)}>
      <option value="">{data.vpcs.loading ? "Memuat VPC…" : "Select a VPC"}</option>
      {vpcs.map((row) => <option key={row.id} value={row.id}>{row.name} ({row.cidr})</option>)}
    </NetworkSelect>
    {!data.vpcs.loading && !data.vpcs.error && !vpcs.length && <Link className="network-text-link" href="/VPC-lite/create">Buat VPC terlebih dahulu</Link>}
    {!!vpcId && !vpc && !data.vpcs.loading && !data.vpcs.error && <span className="network-field-error">VPC ini sudah tidak tersedia. Pilih VPC kembali.</span>}
  </NetworkField>;

  function renderSection() {
    if (step === "vpc") return <form id="network-step-form" className="network-form-card network-section-body" onSubmit={createVpc} noValidate>
      <h2>VPC settings</h2>
      {vpc ? <><NetworkSummary rows={[["Name", vpc.name], ["IPv4 CIDR", vpc.cidr], ["VPC ID", vpc.id]]} />
        <div className="network-form-actions"><button type="button" className="network-button" disabled={disabled} onClick={() => { setCreatedVpc(null); setCompleted({}); startNavigation(() => router.replace(href("vpc", ""))); mutation.clear(); }}>Buat VPC lain</button><button type="button" className="network-button primary" disabled={disabled} onClick={() => navigate("subnets")}>Lanjut ke Subnet</button></div></> : <>
        <fieldset className="network-radio-group"><legend>Resources to create</legend><p>Pilih VPC saja atau lanjutkan konfigurasi resource pendukung setelah VPC dibuat.</p>
          <div className="network-radio-tiles">{([['only', 'VPC only', 'Buat VPC terlebih dahulu.'], ['more', 'VPC and more', 'Lanjutkan ke subnet, routes, internet gateway, dan NACL.']] as const).map(([value, label, hint]) => <label key={value} data-selected={mode === value}><input type="radio" name="vpc-mode" value={value} checked={mode === value} disabled={disabled} onChange={() => setMode(value)} /><span><strong>{label}</strong><small>{hint}</small></span></label>)}</div>
        </fieldset>
        <NetworkField onApply={(value) => { setName(value); mutation.revalidate({ name: nameError(value), cidr: cidrError(cidr.trim()) }, ["name"]); }} id="vpc-name" label="VPC Name" required hint="Nama VPC yang akan disimpan pada NETRA." error={mutation.fields.name}><input id="vpc-name" maxLength={100} value={name} placeholder="netra-lab" disabled={disabled} aria-invalid={!!mutation.fields.name} aria-describedby={mutation.fields.name ? "vpc-name-error" : "vpc-name-hint"} onChange={(event) => { setName(event.target.value); mutation.revalidate({ name: nameError(event.target.value), cidr: cidrError(cidr.trim()) }, ["name"]); }} /></NetworkField>
        <NetworkField onApply={(value) => { setCidr(value); mutation.revalidate({ name: nameError(name), cidr: cidrError(value.trim()) }, ["cidr"]); }} id="vpc-cidr" label="IPv4 CIDR block" required hint="Rentang alamat VPC, misalnya 10.0.0.0/16." error={mutation.fields.cidr}><input id="vpc-cidr" value={cidr} placeholder="10.0.0.0/16" disabled={disabled} aria-invalid={!!mutation.fields.cidr} aria-describedby={mutation.fields.cidr ? "vpc-cidr-error" : "vpc-cidr-hint"} onChange={(event) => { setCidr(event.target.value); mutation.revalidate({ name: nameError(name), cidr: cidrError(event.target.value.trim()) }, ["cidr"]); }} /></NetworkField>
        <p className="network-muted">Konfigurasi ini menggunakan IPv4. Setiap resource disimpan lewat langkahnya masing-masing.</p>
        <button type="button" className="network-text-link" disabled={disabled} onClick={() => navigate("subnets", "")}>Gunakan VPC yang sudah ada</button>
      </>}
    </form>;

    if (step === "tags") return <section className="network-form-card network-section-body">
      <h2>Tags Settings</h2>
      <NetworkInfo title="Tag belum tersedia">Layanan NETRA saat ini belum mendukung penyimpanan tag. Field ini tidak dikirim saat membuat VPC atau subnet.</NetworkInfo>
      <NetworkField id="tag-key" label="Key Name"><input id="tag-key" placeholder="Belum tersedia" disabled /></NetworkField>
      <NetworkField id="tag-value" label="Value"><input id="tag-value" placeholder="Belum tersedia" disabled /></NetworkField>
      {vpc && <NetworkSummary title="Resource jaringan" rows={[["VPC", `${vpc.name} (${vpc.cidr})`], ["Subnets", data.subnets.error ? "Belum dapat dimuat" : subnets.length], ["Route tables", data.tables.error ? "Belum dapat dimuat" : tables.length], ["Internet gateways", data.gateways.error ? "Belum dapat dimuat" : gateways.length], ["Network ACLs", data.nacls.error ? "Belum dapat dimuat" : nacls.length]]} />}
    </section>;

    if (!vpc) return <section className="network-form-card network-section-body"><h2>{steps[step].section}</h2>{vpcSelector}<NetworkInfo>Pilih VPC yang tersedia untuk melihat dan mengonfigurasi resource miliknya.</NetworkInfo></section>;

    if (step === "subnets") return <form id="network-step-form" className="network-form-card network-section-body" onSubmit={createSubnet} noValidate>
      <h2>1. VPC Configuration</h2>
      <div className="network-vpc-facts"><NetworkField onApply={selectVpc} id="selected-vpc" label="Selected VPC"><NetworkSelect id="selected-vpc" value={vpc.id} disabled={!canSelect} onChange={(event) => selectVpc(event.target.value)}>{vpcs.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</NetworkSelect></NetworkField><div><span>IPv4 CIDR</span><strong>{vpc.cidr}</strong></div></div>
      <h2>2. Subnet Configuration</h2>
      {recentSubnet && <NetworkInfo tone="success" title="Subnet tersimpan">{recentSubnet.name} ({recentSubnet.cidr}) — {recentSubnet.type}</NetworkInfo>}
      <div className="network-subnet-layout">
        <div className="network-subnet-card">
          <fieldset className="network-radio-group"><legend>Subnet Type</legend><div className="network-type-options">{(["public", "private"] as const).map((type) => <label key={type}><input type="radio" name="subnet-type" checked={subnetType === type} disabled={disabled} onChange={() => setSubnetType(type)} />{type === "public" ? "Public Subnet" : "Private Subnet"}</label>)}</div></fieldset>
          <p className="network-muted">{subnetType === "public" ? "Untuk workload dengan jalur jaringan keluar sesuai konfigurasi routing." : "Untuk workload internal sesuai konfigurasi jaringan."}</p>
          <NetworkField onApply={(value) => { setSubnetName(value); setRecentSubnet(null); mutation.revalidate({ name: nameError(value), cidr: subnetCidrError(subnetCidr.trim(), vpc.cidr, subnets) }, ["name"]); }} id="subnet-name" label="Subnet Name" required error={mutation.fields.name}><input id="subnet-name" value={subnetName} maxLength={100} placeholder={subnetType === "public" ? "public-a" : "private-a"} disabled={disabled} aria-invalid={!!mutation.fields.name} onChange={(event) => { setSubnetName(event.target.value); setRecentSubnet(null); mutation.revalidate({ name: nameError(event.target.value), cidr: subnetCidrError(subnetCidr.trim(), vpc.cidr, subnets) }, ["name"]); }} /></NetworkField>
          <NetworkField onApply={applySubnetCorrection} id="subnet-cidr" label="IPv4 CIDR Block" required error={subnetError || undefined}><input id="subnet-cidr" value={subnetCidr} placeholder="10.0.1.0/24" disabled={disabled} aria-invalid={!!subnetError} aria-describedby={subnetError ? "subnet-cidr-error" : undefined} onBlur={() => setCidrTouched(true)} onChange={(event) => { setAiNotice(""); setSubnetCidr(event.target.value); setCidrTouched(true); setRecentSubnet(null); mutation.revalidate({ name: nameError(subnetName), cidr: subnetCidrError(event.target.value.trim(), vpc.cidr, subnets) }, ["cidr"]); }} /></NetworkField>
          {aiNotice && <p className="configuration-correction-success" role="status">{aiNotice}</p>}
          <div><strong className="network-label">Routing and NAT</strong><p className="network-muted">Periksa route table setelah subnet dibuat. NAT Gateway belum tersedia.</p></div>
        </div>
        <div className="network-subnet-tags"><div className="network-section-heading"><div><h3>Tags</h3><p className="network-muted">Metadata resource belum tersedia.</p></div><button type="button" className="network-button primary" disabled title="Penyimpanan tag belum tersedia"><FiPlus /> Add Tag</button></div><table className="network-table"><thead><tr><th>Key</th><th>Value</th></tr></thead><tbody><tr><td colSpan={2}>Layanan belum menyediakan data tag.</td></tr></tbody></table></div>
      </div>
      <NetworkInfo title="Network Information">CIDR subnet harus berada dalam rentang VPC dan tidak boleh bertumpang tindih dengan subnet yang sudah ada. Routing dan aturan NACL dapat dikelola melalui langkah berikutnya.</NetworkInfo>
      <NetworkSummary rows={[["VPC", vpc.name], ["VPC CIDR", vpc.cidr], [`${subnetType === "public" ? "Public" : "Private"} subnet`, subnetName || subnetCidr ? `${subnetName || "Belum diisi"} (${subnetCidr || "Belum diisi"})` : "Belum diisi"], ["Routing dan NAT", "Periksa route table setelah subnet dibuat. NAT Gateway belum tersedia."]]} />
    </form>;

    if (step === "internet-gateways") return <form id="network-step-form" className="network-form-card network-section-body" onSubmit={createGateway} noValidate>
      <h2>Internet Gateway Settings</h2>{vpcSelector}
      <NetworkInfo title="Internet Gateway">Gateway dibuat untuk VPC yang dipilih. ID dan status diberikan oleh NETRA. Nama gateway, source route table, dan NAT Gateway tidak termasuk konfigurasi yang tersedia.</NetworkInfo>
      <NetworkSummary rows={[["VPC", `${vpc.name} (${vpc.cidr})`], ["VPC ID", vpc.id], ["Internet gateways", data.gateways.error ? "Belum dapat dimuat" : gateways.length]]} />
      {!!gateways.length && <><h3>Internet gateways tersedia</h3>{gateways.map((row) => <NetworkField key={row.id} id={`gateway-status-${row.id}`} label={`Internet Gateway ${row.id}`} resourceId={row.id} error={["inactive", "error", "failed"].includes(row.status.toLowerCase()) ? "Internet Gateway belum aktif. Periksa koneksi gateway pada VPC ini." : undefined}><input id={`gateway-status-${row.id}`} value={row.status} readOnly /></NetworkField>)}<Link className="network-text-link" href={href("route-tables")}>Kelola route pada VPC ini</Link></>}
    </form>;

    return <><div className="network-scope-selector network-form-card">{vpcSelector}</div>
      {step === "route-tables" && <RouteConfiguration key={`${vpc.id}:${initialTargetId}`} initialTableId={initialTargetId} refreshKey={refreshKey} vpc={vpc} subnets={subnets} tables={tables} hasGateway={gateways.length > 0} unavailable={data.tables.loading || !!data.tables.error || data.subnets.loading || !!data.subnets.error || data.gateways.loading || !!data.gateways.error || !!data.vpcs.error} mutation={mutation} />}
      {step === "nacls" && <NaclConfiguration key={`${vpc.id}:${initialTargetId}`} initialNaclId={initialTargetId} refreshKey={refreshKey} vpc={vpc} subnets={subnets} nacls={nacls} unavailable={data.nacls.loading || !!data.nacls.error || data.subnets.loading || !!data.subnets.error || !!data.vpcs.error} mutation={mutation} />}
    </>;
  }

  const createStep = (step === "vpc" && !vpc) || (step === "subnets" && !!vpc) || (step === "internet-gateways" && !!vpc && !gateways.length);
  const createDisabled = disabled || !!data.vpcs.error || data.vpcs.loading || (step === "subnets" && (data.subnets.loading || !!data.subnets.error)) || (step === "internet-gateways" && (data.gateways.loading || !!data.gateways.error));
  return <ResourceAssistanceProvider scope={{ vpcId: vpc?.id, draft: step === "vpc" ? { name, cidr } : step === "subnets" ? { name: subnetName, cidr: subnetCidr, type: subnetType } : {}, resourceType: step === "vpc" ? "vpc" : step === "internet-gateways" ? "gateway" : step === "subnets" ? "subnet" : undefined }} visible={showHelp} onOpen={() => setShowHelp(true)}><div className="network-builder">
    <NetworkHeading title={steps[step].title} description={step === "subnets" ? "Configure public and private subnets for your VPC." : "Configure your VPC network with the resources available in NETRA."} breadcrumb={step === "vpc" ? "Create VPC" : steps[step].label} refreshing={mutation.pending || navigating} onRefresh={returnToFirstStep} refreshLabel="Kembali ke langkah awal" />
    <section className="network-progress" aria-label="Progres pembuatan jaringan">
      <div className="network-section-heading"><h2>Progres pembuatan</h2><span className="network-progress-status" role="status">{mutation.pending ? "Menyimpan" : "Konfigurasi"}</span></div>
      <p>Konfigurasi disimpan per langkah. Resource yang sudah dibuat dapat dipakai pada langkah berikutnya.</p>
      <ol className="network-stepper">{networkSteps.map((item) => <li key={item} data-active={step === item} data-complete={!!completed[item]}><button type="button" disabled={mutation.pending} aria-current={step === item ? "step" : undefined} onClick={() => navigate(item)}><span className="network-step-circle">{completed[item] && <FiCheck aria-hidden="true" />}</span><span className="network-step-label">{steps[item].label.replace(/\s+(?=\S+$)/, "\n")}</span></button></li>)}</ol>
      <NetworkInfo>Setiap perubahan disimpan secara terpisah. Jika satu langkah gagal, resource yang berhasil dibuat tetap tersedia; periksa data sebelum mencoba lagi.</NetworkInfo>
    </section>
    {Object.entries({ VPC: data.vpcs, Subnet: data.subnets, "Route table": data.tables, "Internet gateway": data.gateways, NACL: data.nacls }).map(([label, resource]) => resource.error && <NetworkInfo key={label} tone="error">{label}: {resource.error} <button type="button" className="network-text-link" disabled={mutation.pending || resource.loading} onClick={() => void resource.reload()}>Coba lagi</button></NetworkInfo>)}
    {mutation.error && <NetworkInfo tone="error">{mutation.error}</NetworkInfo>}
    {mutation.uncertain && <NetworkInfo title="Periksa hasil perubahan"><button type="button" className="network-button" disabled={data.loading} onClick={() => void refresh()}>Perbarui data</button><button type="button" className="network-button" disabled={data.loading} onClick={mutation.reviewed}>Saya sudah memeriksa hasil perubahan</button></NetworkInfo>}
    {mutation.notice && <div role="status"><NetworkInfo tone="success">{mutation.notice}</NetworkInfo></div>}
    <div className={`network-builder-layout${showHelp ? " with-help" : ""}`}>
      <div className="network-sections">{networkSteps.map((item) => <section key={item} className="network-accordion">
        {(item !== "vpc" || step !== "vpc") && <button type="button" className="network-accordion-toggle" disabled={mutation.pending} aria-expanded={step === item} aria-controls={`network-section-${item}`} onClick={() => navigate(item)}><FiInfo aria-hidden="true" /><span>{steps[item].section}</span><FiChevronDown aria-hidden="true" /></button>}
        {step === item && <div className="network-open-section" id={`network-section-${item}`}>{renderSection()}</div>}
      </section>)}</div>
      {showHelp && <NetworkHelp />}
    </div>
    <div className="network-builder-actions">
      <button type="button" className="network-text-link" aria-expanded={showHelp} disabled={mutation.pending} onClick={() => setShowHelp(!showHelp)}><FiMessageCircle /> {showHelp ? "Tutup panduan" : "Bantuan konfigurasi"}</button>
      <div className="network-form-actions"><button type="button" className="network-button" disabled={mutation.pending} onClick={() => router.push(vpc ? `/VPC-lite/vpcs?vpc=${vpc.id}` : "/VPC-lite")}>Cancel</button>
        {nextStep && vpc && step !== "vpc" && <button type="button" className={`network-button${createStep ? "" : " primary"}`} disabled={mutation.pending} onClick={() => navigate(nextStep)}>Lanjut: {steps[nextStep].label}</button>}
        {createStep && <button type="submit" form="network-step-form" className="network-button primary" disabled={createDisabled}>{mutation.pending ? "Menyimpan…" : step === "vpc" ? "Create VPC" : step === "subnets" ? "Create Subnet" : "Create Internet Gateway"}</button>}
        {step === "tags" && <Link className="network-button primary" href={vpc ? `/VPC-lite/vpcs?vpc=${vpc.id}` : "/VPC-lite/vpcs"}>Selesai</Link>}
      </div>
    </div>
    <footer className="network-footer"><span>{vpc ? `${vpc.name} • ${data.subnets.error ? "—" : subnets.length} subnet` : "Belum ada VPC dipilih"}</span><span>NETRA • Linux networking</span></footer>
  </div></ResourceAssistanceProvider>;
}
