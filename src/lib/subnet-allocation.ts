import { parseIpv4Cidr } from "./network-contract";

export type SubnetAllocation =
  | { status: "unknown" }
  | { status: "full"; vpcCidr: string; prefix: number }
  | { status: "prefix_unavailable"; vpcCidr: string; prefix: number }
  | { status: "available"; vpcCidr: string; prefix: number; candidate: string };

// Work with gaps between occupied ranges so even /0 networks need no address scan.
export function subnetAllocation(vpcCidr: string, subnets: { cidr: string }[], requestedCidr: string): SubnetAllocation {
  const vpc = parseIpv4Cidr(vpcCidr);
  if (!vpc?.canonical) return { status: "unknown" };
  const requested = parseIpv4Cidr(requestedCidr.trim());
  const prefix = requested?.prefix ?? Math.max(vpc.prefix, 24);
  const occupied = subnets.map((subnet) => parseIpv4Cidr(subnet.cidr));
  if (occupied.some((range) => !range?.canonical || range.first < vpc.first || range.last > vpc.last)) return { status: "unknown" };
  const ranges = occupied.filter((range): range is NonNullable<typeof range> => !!range).sort((a, b) => a.first - b.first);
  const gaps: { first: number; last: number }[] = [];
  let cursor = vpc.first;
  for (const range of ranges) {
    if (range.first > cursor) gaps.push({ first: cursor, last: range.first - 1 });
    cursor = Math.max(cursor, range.last + 1);
  }
  if (cursor <= vpc.last) gaps.push({ first: cursor, last: vpc.last });
  if (!gaps.length) return { status: "full", vpcCidr, prefix };
  const size = 2 ** (32 - prefix);
  const address = (first: number) => [24, 16, 8, 0].map((shift) => Math.floor(first / 2 ** shift) % 256).join(".");
  // Normalize the user's original range first when it still fits their VPC.
  if (requested && gaps.some((gap) => requested.first >= gap.first && requested.last <= gap.last)) {
    return { status: "available", vpcCidr, prefix, candidate: `${address(requested.first)}/${prefix}` };
  }
  for (const gap of gaps) {
    const first = Math.ceil(gap.first / size) * size;
    if (first + size - 1 <= gap.last) return { status: "available", vpcCidr, prefix, candidate: `${address(first)}/${prefix}` };
  }
  return { status: "prefix_unavailable", vpcCidr, prefix };
}
