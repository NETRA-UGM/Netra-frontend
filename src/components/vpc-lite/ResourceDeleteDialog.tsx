"use client";

import { useEffect, useRef } from "react";
import { FiX } from "react-icons/fi";
import type { NetworkMutation } from "./useNetworkMutation";
import type { DeletableNetworkResource } from "@/lib/network-actions";

export type DeletableResource = DeletableNetworkResource;

export default function ResourceDeleteDialog({ resource, mutation, onClose, onDeleted }: {
  resource: DeletableResource; mutation: NetworkMutation; onClose: () => void; onDeleted: () => void | Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const label = resource.collection === "vpcs" ? "VPC" : resource.collection === "subnets" ? "Subnet" : "Internet Gateway";
  return <dialog ref={dialog} className="console-dialog vpc-delete-dialog" aria-labelledby="network-delete-title" aria-describedby="network-delete-description" onCancel={(event) => { event.preventDefault(); if (!mutation.pending) onClose(); }}>
    <div className="dialog-heading"><h2 id="network-delete-title">Delete {label}</h2><button type="button" className="icon-button" aria-label="Close delete dialog" disabled={mutation.pending} onClick={onClose}><FiX /></button></div>
    <div className="dialog-body"><p id="network-delete-description">Hapus <strong>{resource.name}</strong> dari NETRA?</p><p className="network-muted">Perubahan ini menghapus resource. Jika masih digunakan resource lain, layanan dapat menolak penghapusan.</p>{mutation.error && <p className="network-field-error" role="alert">{mutation.error}</p>}</div>
    <div className="dialog-actions"><button type="button" className="network-button" disabled={mutation.pending} onClick={onClose}>Cancel</button><button type="button" className="network-button vpc-delete-button" disabled={mutation.pending || mutation.uncertain} onClick={() => void mutation.run(`${resource.collection}/${resource.id}`, "DELETE", undefined, `${label} berhasil dihapus.`, async () => { await onDeleted(); onClose(); })}>{mutation.pending ? "Menghapus…" : `Delete ${label}`}</button></div>
  </dialog>;
}
