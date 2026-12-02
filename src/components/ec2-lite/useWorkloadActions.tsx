"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { FiX } from "react-icons/fi";
import type { Workload } from "@/lib/dashboard";
import type { Ec2Data } from "./useEc2Resources";
import { nameError } from "@/lib/network-contract";
import { workloadAddressErrors } from "@/lib/configuration-guidance";
import ConfigurationFeedback from "../configuration/ConfigurationFeedback";
import { ResourceAssistanceProvider } from "../configuration/ResourceAssistance";

type Action = "rename" | "attach" | "detach" | "delete";
type MenuAction = Action | "remote";
type Menu = { id: string; x: number; y: number; trigger: HTMLElement | null };
const labels: Record<MenuAction, string> = { rename: "Rename", attach: "Attach", detach: "Detach", remote: "Remote", delete: "Delete" };

export function useWorkloadActions(
  data: Ec2Data,
  reload: () => Promise<void>,
  onDeleted?: (id: string) => void,
) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const [action, setAction] = useState<{ kind: Action; workload: Workload } | null>(null);
  const router = useRouter();
  const [message, setMessage] = useState("");
  const workload = data.workloads.find((row) => row.id === menu?.id);

  function openMenu(event: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>, id: string) {
    event.preventDefault();
    const bounds = event.currentTarget.getBoundingClientRect();
    const atPointer = "clientX" in event && event.type === "contextmenu" && (event.clientX || event.clientY);
    const trigger = event.target instanceof Element ? event.target.closest<HTMLElement>("button, input, a[href]") : null;
    setMessage("");
    setMenu({
      id,
      x: atPointer && "clientX" in event ? event.clientX : bounds.right - 175,
      y: atPointer && "clientY" in event ? event.clientY : bounds.bottom + 4,
      trigger: trigger ?? event.currentTarget.querySelector<HTMLElement>("button, a[href]"),
    });
  }
  function onRowKeyDown(event: KeyboardEvent<HTMLElement>, id: string) {
    if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) openMenu(event, id);
  }
  function closeMenu(restoreFocus = false) {
    if (restoreFocus) menu?.trigger?.focus();
    setMenu(null);
  }

  return {
    openMenu,
    onRowKeyDown,
    deleteWorkload: (workload: Workload) => {
      setMessage("");
      setAction({ kind: "delete", workload });
      setMenu(null);
    },
    menuId: workload?.id,
    actions: (
      <>
        {menu && workload && createPortal(
          <ContextMenu
            key={`${menu.id}:${menu.x}:${menu.y}`}
            menu={menu}
            workload={workload}
            onClose={closeMenu}
            onAction={(kind) => {
              if (kind === "remote") router.push(`/EC2-lite/workloads/${encodeURIComponent(workload.id)}/remote`);
              else setAction({ kind, workload });
              setMenu(null);
            }}
          />,
          document.body,
        )}
        {action && (
          <ActionDialog
            action={action.kind}
            workload={action.workload}
            data={data}
            onClose={() => setAction(null)}
            onSuccess={() => {
              setMessage(`${labels[action.kind]} completed for ${action.workload.name}.`);
              setAction(null);
              if (action.kind === "delete") onDeleted?.(action.workload.id);
              void reload();
            }}
          />
        )}
        {message && (
          <div className="ec2-action-feedback" role="status">
            {message}
            <button className="icon-button" aria-label="Dismiss action message" onClick={() => setMessage("")}><FiX /></button>
          </div>
        )}
      </>
    ),
  };
}

function ContextMenu({ menu, workload, onClose, onAction }: {
  menu: Menu;
  workload: Workload;
  onClose: (restoreFocus?: boolean) => void;
  onAction: (action: MenuAction) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const attached = !!workload.subnet_id;
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const bounds = node.getBoundingClientRect();
    node.style.left = `${Math.max(8, Math.min(menu.x, window.innerWidth - bounds.width - 8))}px`;
    node.style.top = `${Math.max(8, Math.min(menu.y, window.innerHeight - bounds.height - 8))}px`;
  }, [menu]);
  useEffect(() => {
    const node = ref.current;
    node?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
    function outside(event: PointerEvent) {
      if (!node?.contains(event.target as Node)) onClose();
    }
    function dismiss() { onClose(); }
    function scroll(event: Event) {
      if (!node?.contains(event.target as Node)) onClose();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [onClose]);
  return (
    <div
      ref={ref}
      className="ec2-workload-menu"
      role="menu"
      aria-label={`Actions for ${workload.name}`}
      style={{ left: Math.max(8, Math.min(menu.x, window.innerWidth - 183)), top: Math.max(8, Math.min(menu.y, window.innerHeight - 188)) }}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        const items = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []);
        const current = items.indexOf(document.activeElement as HTMLButtonElement);
        if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
          event.preventDefault();
          const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (current + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
          items[next]?.focus();
        } else if (event.key === "Escape" || event.key === "Tab") {
          event.preventDefault();
          onClose(true);
        }
      }}
    >
      {(["rename", "attach", "detach", "remote", "delete"] as const).map((kind) => (
        <button
          key={kind}
          type="button"
          role="menuitem"
          disabled={kind === "attach" ? attached : kind === "detach" ? !attached : false}
          title={kind === "attach" && attached ? "Detach this workload before attaching it to another subnet" : kind === "detach" && !attached ? "This workload is already detached" : undefined}
          onClick={() => onAction(kind)}
        >{labels[kind]}</button>
      ))}
    </div>
  );
}

function ActionDialog({ action, workload, data, onClose, onSuccess }: {
  action: Action;
  workload: Workload;
  data: Ec2Data;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const inFlight = useRef(false);
  const [subnet, setSubnet] = useState("");
  const [ip, setIp] = useState("");
  const [name, setName] = useState(workload.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [validated, setValidated] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const selectedSubnet = data.subnets.find((row) => row.id === subnet);
  const fields = action === "rename" ? { name: nameError(name), subnet_id: "", ip: "" }
    : action === "attach" ? { name: "", ...workloadAddressErrors(selectedSubnet, ip, data.workloads) } : { name: "", subnet_id: "", ip: "" };
  useEffect(() => { ref.current?.showModal(); }, []);

  return (
    <ResourceAssistanceProvider scope={{ vpcId: selectedSubnet?.vpc_id, subnetId: selectedSubnet?.id, draft: { action, workloadId: workload.id, name, ip } }}><dialog
      ref={ref}
      className="console-dialog ec2-action-dialog"
      aria-labelledby="workload-action-title"
      aria-describedby="workload-action-description"
      onCancel={(event) => { event.preventDefault(); if (!inFlight.current) onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget && !inFlight.current) onClose(); }}
    >
      <div className="dialog-heading">
        <h2 id="workload-action-title">{labels[action]} workload</h2>
        <button className="icon-button" aria-label="Close workload action" disabled={busy} onClick={onClose}><FiX /></button>
      </div>
      <form noValidate onSubmit={async (event) => {
        event.preventDefault();
        if (inFlight.current) return;
        setValidated(true);
        if (Object.values(fields).some(Boolean)) return;
        inFlight.current = true;
        setBusy(true);
        setError("");
        try {
          const response = await fetch(`/api/console/workloads/${encodeURIComponent(workload.id)}${action === "delete" || action === "rename" ? "" : `/${action}`}`, {
            method: action === "delete" ? "DELETE" : action === "rename" ? "PATCH" : "POST",
            headers: { "Content-Type": "application/json" },
            ...(action === "attach" ? { body: JSON.stringify({ subnet_id: subnet, ...(ip.trim() ? { ip: ip.trim() } : {}) }) } : {}),
            ...(action === "rename" ? { body: JSON.stringify({ name: name.trim() }) } : {}),
          });
          if (response.status === 401) { router.replace("/login"); return; }
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || "Aksi belum dapat diselesaikan. Coba lagi.");
          onSuccess();
        } catch (cause) {
          setError(cause instanceof Error && cause.message !== "Failed to fetch" ? cause.message : "Koneksi terputus. Perbarui daftar workload sebelum mencoba lagi.");
        } finally {
          inFlight.current = false;
          setBusy(false);
        }
      }}>
        <div className="dialog-body">
          <p id="workload-action-description">
            {action === "rename" ? <>Ubah nama <strong>{workload.name}</strong>. Pengaturan jaringan workload tetap mengikuti resource yang sama.</> : action === "attach" ? <>Connect <strong>{workload.name}</strong> to a subnet in your VPC.</> : action === "detach" ? <>Disconnect <strong>{workload.name}</strong> from its subnet. Its network connection will be removed.</> : <>Permanently delete <strong>{workload.name}</strong>? This action cannot be undone.</>}
          </p>
          {action === "rename" && <fieldset disabled={busy} className="ec2-attach-fields">
            <label htmlFor="workload-rename-name">Name <span aria-hidden="true">*</span></label>
            <ConfigurationFeedback onApply={(value) => { setName(value); setTouched((previous) => ({ ...previous, name: true })); setError(""); }} id="workload-rename-name" label="Name" error={validated || touched.name ? fields.name : undefined}>
              <input id="workload-rename-name" value={name} required maxLength={100} onChange={(event) => { setName(event.target.value); setTouched((previous) => ({ ...previous, name: true })); setError(""); }} aria-describedby="workload-rename-help" />
            </ConfigurationFeedback>
            <p id="workload-rename-help">Gunakan 1–100 karakter: huruf, angka, spasi, titik, garis bawah, atau tanda hubung.</p>
          </fieldset>}
          {action === "attach" && (
            <fieldset disabled={busy} className="ec2-attach-fields">
              <label htmlFor="workload-attach-subnet">Subnet <span aria-hidden="true">*</span></label>
              <ConfigurationFeedback onApply={(value) => { setSubnet(value); setTouched((previous) => ({ ...previous, subnet_id: true })); setError(""); }} id="workload-attach-subnet" label="Subnet" resourceId={selectedSubnet?.id} error={validated || touched.subnet_id ? fields.subnet_id : undefined}>
              <select id="workload-attach-subnet" value={subnet} required onChange={(event) => { setSubnet(event.target.value); setTouched((previous) => ({ ...previous, subnet_id: true })); setError(""); }}>
                <option value="">Select a subnet</option>
                {data.subnets.map((row) => <option key={row.id} value={row.id}>{data.vpcs.find((vpc) => vpc.id === row.vpc_id)?.name ?? "VPC"} / {row.name} ({row.cidr})</option>)}
              </select>
              </ConfigurationFeedback>
              {!data.subnets.length && <p className="ec2-field-error">Belum ada subnet. Buat subnet pada VPC terlebih dahulu.</p>}
              <label htmlFor="workload-attach-ip">Private IPv4 address <span>(optional)</span></label>
              <ConfigurationFeedback onApply={(value) => { setIp(value); setTouched((previous) => ({ ...previous, ip: true })); setError(""); }} id="workload-attach-ip" label="Private IPv4 address" error={validated || touched.ip ? fields.ip : undefined}>
                <input id="workload-attach-ip" placeholder="e.g. 10.0.1.10" value={ip} onChange={(event) => { setIp(event.target.value); setTouched((previous) => ({ ...previous, ip: true })); setError(""); }} aria-describedby="workload-attach-ip-help" />
              </ConfigurationFeedback>
              <p id="workload-attach-ip-help">Leave empty to let NETRA assign an IP address.</p>
            </fieldset>
          )}
          {error && <p className="ec2-field-error" role="alert">{error}</p>}
        </div>
        <div className="dialog-actions">
          <button type="button" className="ec2-button" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className={`ec2-button ${action === "delete" ? "danger" : "orange"}`} disabled={busy || (action === "attach" && !data.subnets.length)}>{busy ? "Processing…" : `${labels[action]} workload`}</button>
        </div>
      </form>
    </dialog></ResourceAssistanceProvider>
  );
}
