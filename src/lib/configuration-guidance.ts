import { parseIpv4Cidr, type FieldErrors } from "./network-contract";
import type { Subnet, Workload } from "./dashboard";
import type { ConfigurationIssue } from "./configuration-assistance";

export type AssistanceScope = {
  vpcId?: string;
  subnetId?: string;
  resourceType?: "vpc" | "subnet" | "route_table" | "nacl" | "gateway";
  resourceId?: string;
  draft?: Record<string, string | number | boolean | null>;
};

export function fieldIncidents(id: string, issues: ConfigurationIssue[], resourceId?: string) {
  if (/route-table$/.test(id)) return issues.filter((issue) => issue.resourceType === "route_table" && (!resourceId || issue.resourceId === resourceId));
  if (/network-acl$/.test(id)) return issues.filter((issue) => ["nacl", "network_acl"].includes(issue.resourceType ?? "") && (!resourceId || issue.resourceId === resourceId));
  if (/gateway-status/.test(id)) return issues.filter((issue) => issue.field === "gateway" && (!resourceId || issue.resourceId === resourceId));
  if (/vpc$/.test(id)) return issues.filter((issue) => issue.field === "vpc");
  if (/subnet$/.test(id)) return issues.filter((issue) => issue.resourceType === "subnet" && (!resourceId || issue.resourceId === resourceId));
  return [];
}

export function scopeAssistanceIssues(issues: ConfigurationIssue[], scope: AssistanceScope) {
  if (!scope.resourceType) return issues;
  if (scope.resourceType === "vpc" || (scope.resourceType === "subnet" && !scope.subnetId)) return issues.filter((issue) => issue.field === "vpc");
  if (scope.resourceType === "gateway") return issues.filter((issue) => issue.field === "gateway" && (!scope.resourceId || issue.resourceId === scope.resourceId));
  const types = scope.resourceType === "nacl" ? ["nacl", "network_acl"] : [scope.resourceType];
  return issues.filter((issue) => types.includes(issue.resourceType ?? "") && (!scope.resourceId || issue.resourceId === scope.resourceId));
}

export function workloadAddressErrors(subnet: Subnet | undefined, ip: string, workloads: Workload[]): FieldErrors {
  const errors: FieldErrors = {};
  if (!subnet) errors.subnet_id = "Pilih subnet yang tersedia.";
  if (ip.trim()) {
    const address = parseIpv4Cidr(`${ip.trim()}/32`);
    const range = subnet && parseIpv4Cidr(subnet.cidr);
    if (!address) errors.ip = "Masukkan alamat IPv4 yang valid.";
    else if (subnet && (!range || address.first <= range.first || address.first >= range.last || ip.trim() === subnet.gateway_ip)) errors.ip = "Gunakan alamat host di dalam subnet, selain alamat gateway.";
    else if (subnet && workloads.some((row) => row.subnet_id === subnet.id && row.ip === ip.trim())) errors.ip = "Alamat IPv4 ini sudah digunakan workload lain.";
  }
  return errors;
}
