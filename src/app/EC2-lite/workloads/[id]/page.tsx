import { notFound } from "next/navigation";
import Workloads from "@/components/ec2-lite/Workloads";

export default async function WorkloadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    notFound();
  }
  return <Workloads key={id} workloadId={id.toLowerCase()} />;
}
