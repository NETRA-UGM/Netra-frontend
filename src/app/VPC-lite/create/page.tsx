import VpcBuilder from "@/components/vpc-lite/VpcBuilder";
import { networkSteps, type NetworkStep } from "@/lib/network-contract";

export default async function CreateVpcPage({ searchParams }: { searchParams: Promise<{ step?: string; vpc?: string; table?: string; nacl?: string }> }) {
  const query = await searchParams;
  const step = networkSteps.includes(query.step as NetworkStep) ? query.step as NetworkStep : "vpc";
  return <VpcBuilder step={step} initialVpcId={query.vpc ?? ""} initialTargetId={step === "route-tables" ? query.table ?? "" : step === "nacls" ? query.nacl ?? "" : ""} />;
}
