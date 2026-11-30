import { notFound } from "next/navigation";
import { uuidPattern } from "@/lib/network-contract";
import WorkloadRemotePage from "@/components/ec2-lite/WorkloadRemotePage";

export default async function RemotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidPattern.test(id)) notFound();
  return <WorkloadRemotePage key={id.toLowerCase()} id={id.toLowerCase()} />;
}
