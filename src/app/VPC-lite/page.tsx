import type { Metadata } from "next";
import VpcOverview from "@/components/vpc-lite/VpcOverview";

export const metadata: Metadata = {
  title: "VPC-lite | NETRA",
  description:
    "Create and manage virtual networks, subnets, and workload connectivity in NETRA.",
};

export default function VpcPage() {
  return <VpcOverview />;
}
