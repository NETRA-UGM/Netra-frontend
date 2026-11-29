// Network contracts verified against the active NETRA API v0.2.0:
// https://srv-cloud.tail1509fb.ts.net/api/openapi.json
import type { Vpc, Gateway, RouteTable, NetworkAcl } from "./dashboard";

export type { Vpc, Gateway, RouteTable, NetworkAcl };
export type NetworkSubnet = {
  id: string;
  vpc_id: string;
  name: string;
  cidr: string;
  type: string;
  gateway_ip: string;
  bridge_name: string;
};
export type NetworkRoute = {
  id: string;
  route_table_id: string;
  destination: string;
  target: string;
};
export type NaclRule = {
  id: string;
  nacl_id: string;
  rule_no: number;
  direction: string;
  protocol: string;
  cidr: string;
  action: string;
  port_from: number | null;
  port_to: number | null;
};
export type VpcCreate = { name: string; cidr: string };
export type NameUpdate = { name: string };
export type SubnetCreate = VpcCreate & { vpc_id: string; type: "public" | "private" };
export type IgwCreate = { vpc_id: string };
export type RouteCreate = { destination: string; target: "local" | "igw" };
export type NaclRuleInput = {
  rule_no: number;
  direction: "inbound" | "outbound";
  protocol: "tcp" | "udp" | "icmp" | "all";
  cidr: string;
  action: "allow" | "deny";
  port_from?: number | null;
  port_to?: number | null;
};
export const networkCollections = ["vpcs", "subnets", "route-tables", "internet-gateways", "nacls"] as const;
export type NetworkCollection = (typeof networkCollections)[number];
export const networkSteps = ["vpc", "subnets", "route-tables", "internet-gateways", "nacls", "tags"] as const;
export type NetworkStep = (typeof networkSteps)[number];
export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type FieldErrors = Record<string, string>;

export function parseIpv4Cidr(value: string) {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(value);
  if (!match) return null;
  const octets = match.slice(1, 5).map(Number);
  const prefix = Number(match[5]);
  if (octets.some((octet, i) => octet > 255 || String(octet) !== match[i + 1]) || prefix > 32) return null;
  const address = octets.reduce((total, octet) => total * 256 + octet, 0);
  const size = 2 ** (32 - prefix);
  const first = Math.floor(address / size) * size;
  return { first, last: first + size - 1, prefix, canonical: first === address };
}

export function cidrError(value: string) {
  const range = parseIpv4Cidr(value);
  if (!range) return "Masukkan CIDR IPv4 yang valid, misalnya 10.0.1.0/24.";
  return range.canonical ? "" : "CIDR harus dimulai pada alamat jaringan, bukan alamat host.";
}

export function subnetCidrError(cidr: string, vpcCidr: string, existing: Pick<NetworkSubnet, "cidr">[]) {
  const error = cidrError(cidr);
  if (error) return error;
  const subnet = parseIpv4Cidr(cidr)!;
  const vpc = parseIpv4Cidr(vpcCidr);
  if (!vpc || subnet.first < vpc.first || subnet.last > vpc.last)
    return "Rentang subnet harus berada di dalam CIDR VPC yang dipilih.";
  if (existing.some((item) => {
    const range = parseIpv4Cidr(item.cidr);
    return range && subnet.first <= range.last && subnet.last >= range.first;
  })) return "CIDR subnet bertumpang tindih dengan subnet yang sudah ada.";
  return "";
}

export function nameError(value: string) {
  return /^[A-Za-z0-9 _.-]{1,100}$/.test(value.trim())
    ? ""
    : "Gunakan 1–100 karakter: huruf, angka, spasi, titik, garis bawah, atau tanda hubung.";
}

// Select only documented request fields. Unsupported fields never reach NETRA.
export function validateNetworkInput(kind: "vpc" | "subnet" | "igw" | "route" | "rule" | "name", body: unknown) {
  const errors: FieldErrors = {};
  const input = body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : {};
  const output: Record<string, string | number | null> = {};
  const text = (key: string) => typeof input[key] === "string" ? (input[key] as string).trim() : "";
  if (kind === "name") {
    output.name = text("name");
    if (nameError(output.name)) errors.name = nameError(output.name);
  }
  if (kind === "vpc" || kind === "subnet") {
    output.name = text("name");
    output.cidr = text("cidr");
    if (nameError(output.name)) errors.name = nameError(output.name);
    if (cidrError(output.cidr)) errors.cidr = cidrError(output.cidr);
  }
  if (kind === "subnet" || kind === "igw") {
    output.vpc_id = text("vpc_id");
    if (!uuidPattern.test(output.vpc_id)) errors.vpc_id = "Pilih VPC yang valid.";
  }
  if (kind === "subnet") {
    output.type = text("type");
    if (!["public", "private"].includes(output.type)) errors.type = "Pilih public atau private.";
  }
  if (kind === "route") {
    output.destination = text("destination");
    output.target = text("target");
    if (cidrError(output.destination)) errors.destination = cidrError(output.destination);
    if (!["local", "igw"].includes(output.target)) errors.target = "Target route harus local atau igw.";
  }
  if (kind === "rule") {
    const ruleNumber = input.rule_no;
    if (typeof ruleNumber !== "number" || !Number.isInteger(ruleNumber) || ruleNumber < 1 || ruleNumber > 32766)
      errors.rule_no = "Nomor aturan harus 1–32766.";
    else output.rule_no = ruleNumber;
    for (const [key, choices] of Object.entries({ direction: ["inbound", "outbound"], protocol: ["tcp", "udp", "icmp", "all"], action: ["allow", "deny"] })) {
      output[key] = text(key);
      if (!choices.includes(output[key] as string)) errors[key] = "Pilih nilai yang tersedia.";
    }
    output.cidr = text("cidr");
    if (cidrError(output.cidr)) errors.cidr = cidrError(output.cidr);
    for (const key of ["port_from", "port_to"]) {
      const value = input[key];
      if (value == null) output[key] = null;
      else if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 65535)
        errors[key] = "Port harus 0–65535 atau dikosongkan.";
      else output[key] = value;
    }
    if ((output.port_from == null) !== (output.port_to == null)) errors.port_to = "Isi kedua batas port atau kosongkan keduanya.";
    if (typeof output.port_from === "number" && typeof output.port_to === "number" && output.port_from > output.port_to)
      errors.port_to = "Port akhir harus sama atau lebih besar daripada port awal.";
    if (output.protocol === "icmp" || output.protocol === "all") {
      output.port_from = null;
      output.port_to = null;
    }
  }
  return { payload: output, errors };
}
