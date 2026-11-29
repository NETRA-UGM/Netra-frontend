import type { Gateway, NetworkAcl, NetworkSubnet, RouteTable } from "./network-contract";
import type { Workload } from "./dashboard";

export const vpcDetailTabs = ["resource-map", "subnets", "route-tables", "internet-gateways", "nacls", "tags"] as const;
export type VpcDetailTab = (typeof vpcDetailTabs)[number];
export const vpcDetailLabels: Record<VpcDetailTab, string> = {
  "resource-map": "Resource map", subnets: "Subnets", "route-tables": "Route tables", "internet-gateways": "Internet Gateways", nacls: "Network ACLs", tags: "Tags",
};

export function scopeVpcResources(vpcId: string, resources: {
  subnets: NetworkSubnet[]; tables: RouteTable[]; gateways: Gateway[]; nacls: NetworkAcl[]; workloads: Workload[];
}) {
  const subnets = resources.subnets.filter((row) => row.vpc_id === vpcId);
  const subnetIds = new Set(subnets.map((row) => row.id));
  return {
    subnets,
    tables: resources.tables.filter((row) => row.vpc_id === vpcId && subnetIds.has(row.subnet_id)),
    gateways: resources.gateways.filter((row) => row.vpc_id === vpcId),
    nacls: resources.nacls.filter((row) => subnetIds.has(row.subnet_id)),
    workloads: resources.workloads.filter((row) => row.subnet_id !== null && subnetIds.has(row.subnet_id)),
  };
}

export function vpcDetailHref(vpcId: string, tab: VpcDetailTab = "resource-map") {
  return `/VPC-lite/vpcs/${encodeURIComponent(vpcId)}${tab === "resource-map" ? "" : `?tab=${tab}`}`;
}

export function networkConfigurationHref(vpcId: string, step: Exclude<VpcDetailTab, "resource-map" | "tags">, resourceId?: string) {
  const query = new URLSearchParams({ step, vpc: vpcId });
  if (resourceId && step === "route-tables") query.set("table", resourceId);
  if (resourceId && step === "nacls") query.set("nacl", resourceId);
  return `/VPC-lite/create?${query}`;
}
