import type { ReactNode } from "react";
import { requireUsername } from "@/lib/session";
import Ec2Shell from "@/components/ec2-lite/Ec2Shell";
import "../dashboard/dashboard.css";
import "../dashboard/sidebar.css";
import "./ec2-lite.css";
import "./remote-terminal.css";

export default async function Ec2Layout({ children }: { children: ReactNode }) {
  const username = await requireUsername();
  return <Ec2Shell username={username}>{children}</Ec2Shell>;
}
