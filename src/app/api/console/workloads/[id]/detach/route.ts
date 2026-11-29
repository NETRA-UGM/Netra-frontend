import { mutateWorkload } from "@/lib/workload-mutation";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return mutateWorkload(request, (await params).id, "detach");
}
