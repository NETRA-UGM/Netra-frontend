import "server-only";

export const sessionCookie = "netra_session";

export function backendEndpoint(path: string) {
  const base = process.env.BACKEND_URL?.trim();
  if (!base) throw new Error("Konfigurasi layanan belum tersedia.");
  return `${base.replace(/\/+$/, "")}/api/v1/${path}`;
}

// Di belakang Tailscale + Nginx, request.url berisi alamat internal (http://localhost:3000),
// jadi origin dibandingkan dengan host yang dibuka browser (diteruskan proxy).
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host"))?.split(",")[0].trim().toLowerCase();
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
