import type { ReactNode } from "react";
import Ec2Shell from "@/components/ec2-lite/Ec2Shell";
import { requireUsername } from "@/lib/session";
import "../dashboard/dashboard.css";
import "../dashboard/sidebar.css";
import "./vpc-lite.css";
import "./network.css";
import "./vpc-details.css";

export default async function VpcLayout({ children }: { children: ReactNode }) {
  const username = await requireUsername();
  return (
    <Ec2Shell username={username} service="VPC-lite">
      {children}
    </Ec2Shell>
  );
}
