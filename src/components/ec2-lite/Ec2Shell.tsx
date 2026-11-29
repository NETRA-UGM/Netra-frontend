"use client";

import { useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { FiBell, FiChevronDown, FiSearch } from "react-icons/fi";
import DashboardSidebar from "@/components/dashboard/DashboardSidebar";
import { networkMenu } from "@/lib/dashboard";

export default function Ec2Shell({
  username,
  service = "EC2-lite",
  children,
}: {
  username: string;
  service?: "EC2-lite" | "VPC-lite";
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [search, setSearch] = useState("");
  const isVpc = service === "VPC-lite";
  const currentPanel = isVpc
    ? networkMenu.find((item) => pathname === `/VPC-lite/${item.panel}` || pathname.startsWith(`/VPC-lite/${item.panel}/`))?.panel ?? "network"
    : "workloads";
  return (
    <div className={`netra-console ${isVpc ? "vpc-console" : "ec2-console"}`}>
      <DashboardSidebar
        defaultExpanded={false}
        currentPanel={currentPanel}
        onDashboard={() => router.push("/dashboard")}
        onOpen={(panel) =>
          router.push(
            panel === "workloads"
              ? "/EC2-lite/workloads"
              : panel === "network"
                ? "/VPC-lite"
                : networkMenu.some((item) => item.panel === panel)
                  ? `/VPC-lite/${panel}`
                  : `/dashboard?panel=${panel}`,
          )
        }
      />
      <main className="console-main">
        <header className="console-topbar">
          <form
            className="console-search"
            onSubmit={(event) => {
              event.preventDefault();
              router.push(
                `${isVpc ? "/VPC-lite/vpcs?" : "/EC2-lite/workloads?"}q=${encodeURIComponent(search)}`,
              );
            }}
          >
            <input
              aria-label={isVpc ? "Search VPCs" : "Search workloads"}
              placeholder="Search here"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <button className="icon-button" type="submit" aria-label="Search">
              <FiSearch />
            </button>
          </form>
          <div className="console-account">
            <button
              className="icon-button notification-button"
              aria-label="Notifications"
              onClick={() => router.push("/dashboard?panel=incidents")}
            >
              <FiBell />
            </button>
            <button
              className="account-button"
              onClick={() => router.push("/dashboard?panel=settings")}
            >
              <span className="console-avatar">
                {username.slice(0, 1).toUpperCase()}
              </span>
              <span>{username}</span>
              <FiChevronDown />
            </button>
          </div>
        </header>
        <div className={isVpc ? "vpc-content" : "ec2-content"}>{children}</div>
      </main>
    </div>
  );
}
