import type { Workload } from "@/lib/dashboard";
import type { Ec2Data } from "./useEc2Resources";
import WorkloadState from "./WorkloadState";

export default function WorkloadDetails({
  workload,
  data,
  refreshing,
}: {
  workload: Workload;
  data: Ec2Data;
  refreshing: boolean;
}) {
  const subnet = data.subnets.find((row) => row.id === workload.subnet_id);
  const vpc = data.vpcs.find((row) => row.id === subnet?.vpc_id);
  return (
    <section className="ec2-workload-details-card" aria-labelledby="workload-details-title" aria-busy={refreshing}>
      <h2 id="workload-details-title">Details</h2>
      <dl>
        <div>
          <dt>Instance ID</dt>
          <dd>{workload.id}</dd>
        </div>
        <div>
          <dt>Private IPv4 address</dt>
          <dd>{workload.ip ?? "—"}</dd>
        </div>
        <div>
          <dt>VPC</dt>
          <dd>{vpc?.name ?? "—"}</dd>
        </div>
        <div>
          <dt>Created</dt>
          <dd>—</dd>
        </div>
        <div>
          <dt>Instance state</dt>
          <dd><WorkloadState status={workload.status} /></dd>
        </div>
        <div>
          <dt>Subnet IPv4 CIDR</dt>
          <dd>{subnet?.cidr ?? "—"}</dd>
        </div>
        <div>
          <dt>Subnet</dt>
          <dd>{subnet?.name ?? "—"}</dd>
        </div>
        <div>
          <dt>Namespace</dt>
          <dd>{workload.netns_name || "—"}</dd>
        </div>
      </dl>
    </section>
  );
}
