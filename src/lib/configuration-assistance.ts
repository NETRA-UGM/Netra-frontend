import type { Gateway, Subnet, Vpc } from "./dashboard";

export type ConfigurationField = "name" | "vpc" | "subnet" | "gateway";
export type ConfigurationIssue = {
  id: string;
  field: ConfigurationField;
  title: string;
  message: string;
  source: "validation" | "ai";
  suggestions: string[];
  href?: string;
  resourceType?: string;
  resourceId?: string;
};
export type ConfigurationIncident = {
  id: string;
  vpc_id: string;
  resource_type: string;
  resource_id: string;
  category: string;
  symptom: string | null;
  status: string;
  resolved_at: string | null;
};
export type ConfigurationRemediation = {
  id: string;
  incident_id: string;
  diagnosis: string | null;
  plan: unknown[] | null;
  status: string;
};

export function localConfigurationIssues({ name, vpc, subnet, gateways, checked }: {
  name: string; vpc?: Vpc; subnet?: Subnet; gateways: Gateway[];
  checked: Partial<Record<ConfigurationField, boolean>>;
}): ConfigurationIssue[] {
  const issues: ConfigurationIssue[] = [];
  if (checked.name && !/^[A-Za-z0-9 _.-]{1,100}$/.test(name.trim())) issues.push({
    id: "name", field: "name", title: "Nama workload belum valid", source: "validation",
    message: "Gunakan 1–100 karakter berupa huruf, angka, spasi, titik, garis bawah, atau tanda hubung.",
    suggestions: [],
  });
  if (checked.vpc && !vpc) issues.push({
    id: "vpc", field: "vpc", title: "VPC belum dipilih", source: "validation",
    message: "Pilih VPC yang tersedia sebelum menghubungkan workload ke subnet.",
    suggestions: [], href: "/VPC-lite/vpcs",
  });
  if (checked.subnet && !subnet) issues.push({
    id: "subnet", field: "subnet", title: "Subnet belum dipilih", source: "validation",
    message: "Pilih subnet dalam VPC yang dipilih agar workload memiliki penempatan jaringan.",
    suggestions: [],
    href: vpc ? `/VPC-lite/create?step=subnets&vpc=${vpc.id}` : "/VPC-lite/vpcs",
  });
  if (vpc && subnet?.type === "public" && !gateways.some((gateway) => gateway.vpc_id === vpc.id && gateway.status === "active")) issues.push({
    id: "gateway", field: "gateway", title: "Internet Gateway belum aktif", source: "validation",
    message: `Subnet public ${subnet.name} belum memiliki Internet Gateway aktif pada ${vpc.name}. Akses internet dapat terganggu.`,
    suggestions: [],
    href: `/VPC-lite/create?step=internet-gateways&vpc=${vpc.id}`,
  });
  return issues;
}

export function incidentConfigurationIssues({ incidents, remediations, vpcId, subnetId, gatewayIds, routeTableIds, naclIds }: {
  incidents: ConfigurationIncident[]; remediations: ConfigurationRemediation[];
  vpcId: string; subnetId?: string; gatewayIds: string[]; routeTableIds: string[]; naclIds: string[];
}): ConfigurationIssue[] {
  return incidents.flatMap((incident): ConfigurationIssue[] => {
    if (incident.vpc_id !== vpcId || incident.resolved_at || ["resolved", "closed"].includes(incident.status.toLowerCase())) return [];
    const type = incident.resource_type.toLowerCase().replaceAll("-", "_").replace(/s$/, "");
    const field: ConfigurationField | undefined = type === "vpc" && incident.resource_id === vpcId ? "vpc"
      : type === "subnet" && incident.resource_id === subnetId ? "subnet"
      : ["igw", "internet_gateway", "gateway"].includes(type) && gatewayIds.includes(incident.resource_id) ? "gateway"
      : ((["route_table", "route"].includes(type) && routeTableIds.includes(incident.resource_id)) || (["nacl", "network_acl"].includes(type) && naclIds.includes(incident.resource_id))) ? "subnet" : undefined;
    if (!field) return [];
    const remediation = remediations.find((row) => row.incident_id === incident.id && !["rejected", "failed"].includes(row.status.toLowerCase()));
    const href = field === "gateway" ? `/VPC-lite/create?step=internet-gateways&vpc=${vpcId}`
      : type === "route_table" ? `/VPC-lite/create?step=route-tables&vpc=${vpcId}&table=${incident.resource_id}`
      : ["nacl", "network_acl"].includes(type) ? `/VPC-lite/create?step=nacls&vpc=${vpcId}&nacl=${incident.resource_id}`
      : `/VPC-lite/vpcs/${vpcId}?tab=${field === "vpc" ? "resource-map" : "subnets"}`;
    const suggestions = (remediation?.plan ?? []).flatMap((step): string[] => {
      if (typeof step === "string") return [step];
      if (step && typeof step === "object") {
        const description = (step as Record<string, unknown>).description;
        if (typeof description === "string") return [description];
      }
      return [];
    });
    return [{ id: incident.id, field, title: incident.category.replaceAll("_", " "),
      message: remediation?.diagnosis?.trim() || incident.symptom?.trim() || "Gangguan konfigurasi terdeteksi pada resource ini.",
      source: remediation?.diagnosis ? "ai" : "validation",
      suggestions: suggestions.length ? suggestions : [remediation?.diagnosis ? "Periksa konfigurasi resource sesuai diagnosis di atas." : "Diagnosis AI belum tersedia untuk insiden ini. Perbarui saran untuk memeriksa kembali."],
      href, resourceType: type, resourceId: incident.resource_id }];
  });
}
