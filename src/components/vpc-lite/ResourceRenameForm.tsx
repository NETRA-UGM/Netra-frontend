"use client";

import { useState } from "react";
import { validateNetworkInput } from "@/lib/network-contract";
import type { NetworkMutation } from "./useNetworkMutation";
import { NetworkField } from "./NetworkUI";

export default function ResourceRenameForm({ path, name, mutation, onClose, onSaved, disabled = false }: {
  path: string; name: string; mutation: NetworkMutation; onClose: () => void; onSaved: () => Promise<unknown>; disabled?: boolean;
}) {
  const [value, setValue] = useState(name);
  return <form className="network-inline-form" noValidate onSubmit={async (event) => {
    event.preventDefault();
    if (disabled) return;
    const validation = validateNetworkInput("name", { name: value });
    if (Object.keys(validation.errors).length) { mutation.invalid(validation.errors); return; }
    await mutation.run(path, "PATCH", validation.payload, "Nama resource berhasil diperbarui.", async () => { await onSaved(); onClose(); });
  }}>
    <h3>Rename {name}</h3>
    <NetworkField onApply={(next) => { setValue(next); mutation.revalidate(validateNetworkInput("name", { name: next }).errors, ["name"]); }} id="resource-rename" label="Name" required hint="Gunakan 1–100 karakter: huruf, angka, spasi, titik, garis bawah, atau tanda hubung." error={mutation.fields.name}><input id="resource-rename" maxLength={100} value={value} disabled={disabled || mutation.pending || mutation.uncertain} aria-invalid={!!mutation.fields.name} aria-describedby={mutation.fields.name ? "resource-rename-error" : "resource-rename-hint"} onChange={(event) => { setValue(event.target.value); mutation.revalidate(validateNetworkInput("name", { name: event.target.value }).errors, ["name"]); }} /></NetworkField>
    <div className="network-form-actions"><button type="button" className="network-button" disabled={mutation.pending} onClick={() => { mutation.clear(); onClose(); }}>Cancel</button><button type="submit" className="network-button primary" disabled={disabled || mutation.pending || mutation.uncertain}>{mutation.pending ? "Menyimpan…" : "Save Name"}</button></div>
  </form>;
}
