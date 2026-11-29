"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { FiBell, FiChevronDown, FiSearch } from "react-icons/fi";
import DashboardSidebar from "@/components/dashboard/DashboardSidebar";

export default function Ec2Shell({
  username,
  children,
}: {
  username: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  return (
    <div className="netra-console ec2-console">
      <DashboardSidebar
        defaultExpanded={false}
        currentPanel="workloads"
        onDashboard={() => router.push("/dashboard")}
        onOpen={(panel) =>
          router.push(
            panel === "workloads"
              ? "/EC2-lite/workloads"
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
                `/EC2-lite/workloads?q=${encodeURIComponent(search)}`,
              );
            }}
          >
            <input
              aria-label="Search workloads"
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
        <div className="ec2-content">{children}</div>
      </main>
    </div>
  );
}
