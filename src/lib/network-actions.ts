import type { NetworkCollection, NetworkSubnet } from "./network-contract";
import type { Workload } from "./dashboard";

export type NetworkRowResource = { collection: NetworkCollection; id: string; name: string; vpcId?: string; subnetId?: string };
export type NetworkRowAction = "rename" | "configure" | "attach" | "detach" | "delete";
export type RenamableNetworkResource = NetworkRowResource & { collection: "vpcs" | "subnets" | "nacls" };
export type DeletableNetworkResource = NetworkRowResource & { collection: "vpcs" | "subnets" | "internet-gateways" };

export function canRenameNetworkResource(resource: NetworkRowResource): resource is RenamableNetworkResource {
  return ["vpcs", "subnets", "nacls"].includes(resource.collection);
}

export function canDeleteNetworkResource(resource: NetworkRowResource): resource is DeletableNetworkResource {
  return ["vpcs", "subnets", "internet-gateways"].includes(resource.collection);
}

// Attach/detach always act on workloads in the selected resource's subnet
// scope. They never move or recreate a network resource.
export function networkRowActions(resource: NetworkRowResource) {
  const actions: { kind: NetworkRowAction; label: string; reason?: string }[] = [];
  if (canRenameNetworkResource(resource)) actions.push({ kind: "rename", label: "Rename" });
  if (resource.collection === "route-tables" || resource.collection === "nacls") actions.push({
    kind: "configure", label: "Configure", ...(!resource.vpcId ? { reason: "VPC resource ini belum dapat dimuat." } : {}),
  });
  actions.push(
    { kind: "attach", label: "Attach", ...(!hasNetworkScope(resource) ? { reason: "Hubungan subnet resource ini belum dapat dimuat." } : {}) },
    { kind: "detach", label: "Detach", ...(!hasNetworkScope(resource) ? { reason: "Hubungan subnet resource ini belum dapat dimuat." } : {}) },
    { kind: "delete", label: "Delete", ...(canDeleteNetworkResource(resource) ? {} : { reason: `Penghapusan ${resource.collection === "route-tables" ? "Route Table" : "NACL"} secara terpisah belum tersedia.` }) },
  );
  return actions;
}

export function hasNetworkScope(resource: NetworkRowResource) {
  return resource.collection === "vpcs" || !!(resource.subnetId || resource.vpcId);
}

export function scopeWorkloadConnections(resource: NetworkRowResource, subnets: NetworkSubnet[], workloads: Workload[]) {
  const vpcId = resource.collection === "vpcs" ? resource.id : resource.vpcId;
  const scopedSubnets = hasNetworkScope(resource) ? subnets.filter((row) => (!vpcId || row.vpc_id === vpcId) && (!resource.subnetId || row.id === resource.subnetId)) : [];
  const subnetIds = new Set(scopedSubnets.map((row) => row.id));
  return {
    subnets: scopedSubnets,
    attachable: workloads.filter((row) => row.subnet_id === null),
    detachable: workloads.filter((row) => row.subnet_id !== null && subnetIds.has(row.subnet_id)),
  };
}
