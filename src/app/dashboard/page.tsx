import Dashboard, { type Panel } from "@/components/dashboard/Dashboard";
import { requireUsername } from "@/lib/session";
import { networkMenu } from "@/lib/dashboard";
import { redirect } from "next/navigation";
import "./dashboard.css";
import "./sidebar.css";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ panel?: string; create?: string; q?: string }>;
}) {
  const username = await requireUsername();
  const { panel, create, q } = await searchParams;
  if (create === "vpcs") redirect("/VPC-lite/create");
  const allowed = [
    "services",
    "workloads",
    "network",
    "incidents",
    "settings",
    ...networkMenu.map((item) => item.panel),
  ];
  const initialPanel =
    panel && allowed.includes(panel) ? (panel as Panel) : null;
  return (
    <Dashboard
      username={username}
      initialPanel={initialPanel}
      initialQuery={q ?? ""}
      key={`${initialPanel}:${q ?? ""}`}
    />
  );
}
