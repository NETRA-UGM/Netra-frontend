import type { AiAdvice, AiAdviceRequest } from "./ai-advice";
import { cidrError, nameError, subnetCidrError, validateNetworkInput } from "./network-contract";
import { workloadAddressErrors } from "./configuration-guidance";
import type { Subnet, Workload } from "./dashboard";
import { subnetAllocation, type SubnetAllocation } from "./subnet-allocation";

type Resource = Record<string, unknown>;
export type CorrectionContext = Record<string, unknown>;

export function getSubnetAllocation(input: AiAdviceRequest, context: CorrectionContext): SubnetAllocation {
  if (input.field?.id !== "subnet-cidr") return { status: "unknown" };
  const vpc = context.vpc as Resource | undefined;
  if (typeof vpc?.cidr !== "string" || !Array.isArray(context.subnets) ||
    (Array.isArray(context.unavailable) && context.unavailable.includes("subnets")) ||
    (Array.isArray(context.truncated) && context.truncated.includes("subnets")) ||
    context.subnets.some((row) => !row || typeof row.cidr !== "string")) return { status: "unknown" };
  return subnetAllocation(vpc.cidr, context.subnets, input.field.value ?? "");
}

// Model output only becomes an editable draft value after checking the same
// contracts as the forms, plus the inventory returned by the authenticated API.
export function validateAiCorrection(input: AiAdviceRequest, value: string, context: CorrectionContext): boolean {
  const id = input.field?.id;
  if (!id || !input.field?.error || value === input.field.value) return false;
  const rows = (key: string) => Array.isArray(context[key]) ? context[key] as Resource[] : [];
  const complete = (key: string) => ![...(Array.isArray(context.unavailable) ? context.unavailable : []), ...(Array.isArray(context.truncated) ? context.truncated : [])].includes(key);
  const draft = input.scope.draft ?? {};
  if (["workload-name", "vpc-name", "subnet-name", "resource-rename", "workload-rename-name"].includes(id)) return !nameError(value);
  if (id === "vpc-cidr" || id === "rule-cidr") return !cidrError(value);
  if (id === "subnet-cidr") {
    const vpc = context.vpc as Resource | undefined;
    return typeof vpc?.cidr === "string" && Array.isArray(context.subnets) && complete("subnets") &&
      !subnetCidrError(value, vpc.cidr, rows("subnets").filter((row) => typeof row.cidr === "string") as { cidr: string }[]);
  }
  if (id === "workload-vpc" || id === "selected-vpc") return rows("vpcs").some((row) => row.id === value);
  if (id === "workload-subnet" || id === "workload-attach-subnet") return rows("subnets").some((row) => row.id === value && row.vpc_id === input.scope.vpcId);
  if (id === "workload-attach-ip" || id === "network-action-ip") {
    const subnet = context.subnet as Subnet | undefined;
    return !!subnet && (value === "" || (Array.isArray(context.workloads) && complete("workloads"))) &&
      !workloadAddressErrors(subnet, value, rows("workloads") as Workload[]).ip;
  }
  if (id === "route-destination") return !cidrError(value) && Array.isArray(context.routes) && complete("routes") &&
    !rows("routes").some((row) => row.id !== draft.editingRouteId && row.destination === value);
  const ruleKey = ({ "rule-number": "rule_no", "rule-port-from": "port_from", "rule-port-to": "port_to" } as Record<string, string>)[id];
  if (ruleKey) {
    const candidate = { ...draft, [ruleKey]: value };
    const normalized = { ...candidate, ...Object.fromEntries(["rule_no", "port_from", "port_to"].map((key) => [key, candidate[key] === "" || candidate[key] == null ? null : Number(candidate[key])])) };
    const { errors } = validateNetworkInput("rule", normalized);
    if (errors[ruleKey] || (ruleKey.startsWith("port_") && (errors.port_from || errors.port_to))) return false;
    if (ruleKey === "rule_no") return Array.isArray(context.rules) && complete("rules") && !rows("rules").some((row) => row.id !== draft.editingRuleId && row.direction === draft.direction && row.rule_no === Number(value));
    return true;
  }
  return false;
}

export function withValidatedCorrection(advice: AiAdvice, input: AiAdviceRequest, context: CorrectionContext, takeOver = false): AiAdvice {
  const correction = advice.correction;
  const rest = { ...advice };
  delete rest.correction;
  delete rest.blocker;
  const allocation = getSubnetAllocation(input, context);
  if (takeOver && input.field?.error && input.field.id === "subnet-cidr") {
    if (allocation.status === "available") {
      const value = correction && validateAiCorrection(input, correction.value, context) ? correction.value : allocation.candidate;
      if (validateAiCorrection(input, value, context)) return { ...rest, correction: { value } };
    }
  }
  if (input.field?.error && allocation.status === "full") return { ...rest, blocker: {
    code: "subnet_space_exhausted",
    message: `Seluruh rentang ${allocation.vpcCidr} sudah digunakan. Tidak ada CIDR kosong untuk subnet baru di VPC ini.`,
  } };
  if (input.field?.error && allocation.status === "prefix_unavailable") return { ...rest, blocker: {
    code: "subnet_prefix_unavailable",
    message: `VPC ${allocation.vpcCidr} masih memiliki alamat kosong, tetapi tidak ada blok /${allocation.prefix} yang cukup. Gunakan subnet berukuran lebih kecil (angka prefix lebih besar).`,
  } };
  return correction && validateAiCorrection(input, correction.value, context) ? { ...rest, correction: { value: correction.value } } : rest;
}
