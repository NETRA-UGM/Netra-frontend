import { notFound } from "next/navigation";
import NetworkResources from "@/components/vpc-lite/NetworkResources";
import { networkCollections, type NetworkCollection } from "@/lib/network-contract";

export default async function NetworkResourcePage({ params, searchParams }: {
  params: Promise<{ resource: string }>;
  searchParams: Promise<{ q?: string; vpc?: string }>;
}) {
  const [{ resource }, query] = await Promise.all([params, searchParams]);
  if (!networkCollections.includes(resource as NetworkCollection)) notFound();
  return <NetworkResources key={`${resource}:${query.q ?? ""}:${query.vpc ?? ""}`} resource={resource as NetworkCollection} initialQuery={query.q ?? ""} initialVpcId={query.vpc ?? ""} />;
}
