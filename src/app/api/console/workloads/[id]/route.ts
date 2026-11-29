import { mutateWorkload } from "@/lib/workload-mutation";
import { networkProxy } from "@/lib/network-proxy";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return networkProxy(request, ["workloads", (await params).id]);
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return mutateWorkload(request, (await params).id, "delete");
}
