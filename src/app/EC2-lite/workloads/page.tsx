import Workloads from "@/components/ec2-lite/Workloads";

export default async function WorkloadsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; state?: string | string[] }>;
}) {
  const { q = "", state } = await searchParams;
  const query = typeof q === "string" ? q : "";
  const stateFilter = typeof state === "string" ? state : "";
  return (
    <Workloads
      initialQuery={query}
      initialState={stateFilter}
      key={`${query}|${stateFilter}`}
    />
  );
}
