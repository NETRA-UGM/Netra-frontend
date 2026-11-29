import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { backendEndpoint, sessionCookie } from "./backend";

export async function requireUsername() {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) redirect("/login");
  let response: Response;
  try {
    response = await fetch(backendEndpoint("auth/me"), {
      headers: { Authorization: `Bearer ${token}` },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new Error("Layanan NETRA tidak dapat dihubungi.");
  }
  if (response.status === 401) redirect("/login");
  if (!response.ok) throw new Error("Gagal memuat sesi NETRA.");
  const user: { username?: unknown } = await response.json();
  if (typeof user.username !== "string")
    throw new Error("Gagal memuat sesi NETRA.");
  return user.username;
}
