import "server-only";

import { isIP } from "node:net";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { backendEndpoint, sessionCookie } from "@/lib/backend";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function reply(value: object, status = 200) {
  return NextResponse.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function mutateWorkload(
  request: Request,
  id: string,
  action: "attach" | "detach" | "delete",
) {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) return reply({ error: "Silakan login kembali." }, 401);
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return reply({ error: "Permintaan tidak diizinkan." }, 403);
  if (!uuid.test(id)) return reply({ error: "Workload tidak valid." }, 400);

  let payload: { subnet_id: string; ip?: string } | undefined;
  if (action === "attach") {
    try {
      const body = await request.json();
      if (
        typeof body?.subnet_id !== "string" ||
        !uuid.test(body.subnet_id) ||
        (body.ip != null && (typeof body.ip !== "string" || isIP(body.ip) !== 4))
      ) return reply({ error: "Subnet atau alamat IPv4 tidak valid." }, 400);
      payload = { subnet_id: body.subnet_id };
      if (body.ip != null) payload.ip = body.ip;
    } catch {
      return reply({ error: "Data tidak valid." }, 400);
    }
  }
  const options = {
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    redirect: "error" as const,
    cache: "no-store" as const,
  };
  try {
    if (action !== "delete") {
      const current = await fetch(backendEndpoint(`workloads/${id}`), {
        ...options,
        signal: AbortSignal.timeout(10_000),
      });
      if (current.status === 401) return reply({ error: "Silakan login kembali." }, 401);
      if (current.status === 404) return reply({ error: "Workload sudah tidak tersedia. Perbarui daftar workload." }, 404);
      if (!current.ok) return reply({ error: "Status workload belum dapat diperiksa. Perbarui daftar lalu coba lagi." }, 502);
      const workload = await current.json();
      if (!(workload.subnet_id === null || typeof workload.subnet_id === "string"))
        return reply({ error: "Status workload belum dapat diperiksa." }, 502);
      if (action === "detach" && !workload.subnet_id) return reply({ ok: true });
      if (action === "attach" && workload.subnet_id) {
        if (workload.subnet_id === payload?.subnet_id && (!payload?.ip || workload.ip === payload.ip))
          return reply({ ok: true });
        return reply({ error: "Workload masih terhubung ke subnet. Detach terlebih dahulu sebelum mengubah koneksi." }, 409);
      }
    }
    const result = await fetch(backendEndpoint(`workloads/${id}${action === "delete" ? "" : `/${action}`}`), {
      ...options,
      method: action === "delete" ? "DELETE" : "POST",
      ...(payload ? { body: JSON.stringify(payload) } : {}),
      signal: AbortSignal.timeout(20_000),
    });
    if (result.status === 401) return reply({ error: "Silakan login kembali." }, 401);
    if (action === "delete" && result.status === 404) return reply({ ok: true });
    if (!result.ok) return reply({ error: "Aksi belum dapat diselesaikan. Periksa status workload dan konfigurasi subnet lalu coba lagi." }, 502);
    return reply({ ok: true });
  } catch {
    return reply({ error: "Hasil aksi belum dapat dipastikan karena koneksi terputus. Perbarui daftar workload sebelum mencoba lagi." }, 503);
  }
}
