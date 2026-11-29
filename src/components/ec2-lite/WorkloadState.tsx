import { FiCheckCircle, FiCircle, FiPauseCircle } from "react-icons/fi";

export default function WorkloadState({ status }: { status: string }) {
  const value = status.toLowerCase();
  const Icon =
    value === "running"
      ? FiCheckCircle
      : value === "stopped"
        ? FiPauseCircle
        : FiCircle;
  return (
    <span
      className={`ec2-workload-state state-${value === "running" ? "running" : value === "stopped" ? "stopped" : "other"}`}
    >
      <Icon aria-hidden="true" />
      {status}
    </span>
  );
}
