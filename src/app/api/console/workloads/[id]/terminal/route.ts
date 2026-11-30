import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { backendEndpoint, sameOrigin, sessionCookie } from "@/lib/backend";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fallback: Record<number, string> = {
  404: "Workload sudah tidak tersedia. Perbarui daftar workload.",
  409: "Workload belum terhubung ke subnet. Attach workload terlebih dahulu.",
  422: "Perintah kosong atau lebih dari 200 karakter.",
  429: "Perintah sebelumnya masih berjalan, tunggu sampai selesai.",
};

function reply(value: object, status = 200) {
  return NextResponse.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}

// Terminal uji koneksi: perintah diteruskan apa adanya, whitelist dan validasi ada di backend.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) return reply({ error: "Silakan login kembali." }, 401);
  if (!sameOrigin(request)) return reply({ error: "Permintaan tidak diizinkan." }, 403);
  const { id } = await params;
  if (!uuid.test(id)) return reply({ error: "Workload tidak valid." }, 400);
  let command: string;
  try {
    const body = await request.json();
    command = typeof body?.command === "string" ? body.command.trim() : "";
  } catch {
    return reply({ error: "Data tidak valid." }, 400);
  }
  if (!command || command.length > 200) return reply({ error: fallback[422] }, 422);
  try {
    const result = await fetch(backendEndpoint(`workloads/${id}/terminal`), {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ command }),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
    if (result.status === 401) return reply({ error: "Sesi berakhir. Silakan login kembali." }, 401);
    if (fallback[result.status]) {
      let detail: unknown;
      try { detail = (await result.json()).detail; } catch { /* pakai pesan bawaan */ }
      return reply({ error: typeof detail === "string" ? detail.slice(0, 300) : fallback[result.status] }, result.status);
    }
    if (!result.ok) return reply({ error: "Perintah belum dapat dijalankan. Coba lagi." }, 502);
    const data = await result.json();
    if (typeof data?.output !== "string" || typeof data?.exit_code !== "number")
      return reply({ error: "Respons terminal tidak valid." }, 502);
    return reply({ output: data.output, exit_code: data.exit_code });
  } catch {
    return reply({ error: "Koneksi ke layanan terputus atau melebihi batas waktu." }, 503);
  }
}
