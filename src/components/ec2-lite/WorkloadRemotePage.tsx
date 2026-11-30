"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FiArrowLeft, FiChevronRight, FiRefreshCw } from "react-icons/fi";
import { useEc2Resources } from "./useEc2Resources";
import WorkloadRemoteTerminal from "./WorkloadRemoteTerminal";

export default function WorkloadRemotePage({ id }: { id: string }) {
  const router = useRouter();
  const { data, loading, error, reload } = useEc2Resources();
  const workload = data.workloads.find((row) => row.id === id);
  const detailHref = `/EC2-lite/workloads/${encodeURIComponent(id)}`;
  return <div className="ec2-remote-page">
    <nav className="ec2-breadcrumb" aria-label="Breadcrumb"><Link href="/EC2-lite">EC2-lite</Link><FiChevronRight /><Link href="/EC2-lite/workloads">Workloads</Link><FiChevronRight /><Link href={detailHref}>{workload?.name ?? "Workload"}</Link><FiChevronRight /><span aria-current="page">Remote</span></nav>
    <div className="ec2-heading"><div><h1>Remote terminal</h1><p>{workload ? `${workload.name} · ${workload.id}` : "Terminal uji koneksi untuk workload yang dipilih."}</p></div><Link className="ec2-button" href={detailHref}><FiArrowLeft /> Back to workload</Link></div>
    {loading ? <div className="ec2-remote-message" role="status">Memuat data workload…</div> : error ? <div className="ec2-remote-message" role="alert"><h2>Data workload belum dapat dimuat</h2><p>{error}</p><button type="button" className="ec2-button" onClick={() => void reload()}><FiRefreshCw /> Coba lagi</button></div> : !workload ? <div className="ec2-remote-message" role="status"><h2>Workload tidak ditemukan</h2><p>Workload ini sudah dihapus atau tidak tersedia untuk akun kamu.</p><Link className="ec2-button" href="/EC2-lite/workloads">View all workloads</Link></div> : <WorkloadRemoteTerminal workload={workload} onExit={() => router.push(detailHref)} />}
  </div>;
}
