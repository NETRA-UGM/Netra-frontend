import { notFound } from "next/navigation";
import VpcDetails from "@/components/vpc-lite/VpcDetails";
import { uuidPattern } from "@/lib/network-contract";
import { vpcDetailTabs, type VpcDetailTab } from "@/lib/vpc-details";

export default async function VpcDetailPage({ params, searchParams }: {
  params: Promise<{ resource: string; id: string }>;
  searchParams: Promise<{ tab?: string; selected?: string }>;
}) {
  const [{ resource, id }, query] = await Promise.all([params, searchParams]);
  if (resource !== "vpcs" || !uuidPattern.test(id)) notFound();
  const tab = vpcDetailTabs.includes(query.tab as VpcDetailTab) ? query.tab as VpcDetailTab : "resource-map";
  return <VpcDetails key={id.toLowerCase()} id={id.toLowerCase()} activeTab={tab} initialSelectedId={query.selected ?? ""} />;
}
