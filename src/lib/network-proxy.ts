import "server-only";

import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { backendEndpoint, sameOrigin, sessionCookie } from "./backend";
import { uuidPattern, validateNetworkInput } from "./network-contract";

const outputs = {
  vpcs: { id: "string", name: "string", cidr: "string" },
  subnets: { id: "string", vpc_id: "string", name: "string", cidr: "string", type: "string", gateway_ip: "string", bridge_name: "string" },
  "route-tables": { id: "string", vpc_id: "string", subnet_id: "string" },
  "internet-gateways": { id: "string", vpc_id: "string", status: "string" },
  nacls: { id: "string", subnet_id: "string", name: "string" },
  routes: { id: "string", route_table_id: "string", destination: "string", target: "string" },
  rules: { id: "string", nacl_id: "string", rule_no: "number", direction: "string", protocol: "string", cidr: "string", action: "string", port_from: "nullable-number", port_to: "nullable-number" },
  workloads: { id: "string", name: "string", subnet_id: "nullable-string", ip: "nullable-string", netns_name: "string", status: "string" },
} as const;
type OutputKind = keyof typeof outputs;

function reply(value: unknown, status = 200) {
  return NextResponse.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}

function pickOutput(kind: OutputKind, value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid resource");
  const input = value as Record<string, unknown>;
  return Object.fromEntries(Object.entries(outputs[kind]).map(([field, type]) => {
    const entry = input[field];
    if (type === "nullable-number" ? !(entry === null || typeof entry === "number") : type === "nullable-string" ? !(entry === null || typeof entry === "string") : typeof entry !== type)
      throw new Error("Invalid resource field");
    return [field, entry];
  }));
}

export async function networkProxy(request: Request, path: string[]) {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) return reply({ error: "Silakan login kembali." }, 401);
  const method = request.method;
  if (method !== "GET" && !sameOrigin(request)) return reply({ error: "Permintaan tidak diizinkan." }, 403);
  const [resource, resourceId, child, childId] = path;
  let kind: OutputKind;
  let inputKind: Parameters<typeof validateNetworkInput>[0] | undefined;
  let list = false;
  const allowed: string[] = [];
  if (path.length === 1 && ["vpcs", "subnets", "route-tables", "internet-gateways", "nacls", "workloads"].includes(resource)) {
    kind = resource as OutputKind;
    allowed.push("GET");
    list = method === "GET";
    if (resource === "vpcs" || resource === "subnets" || resource === "internet-gateways") {
      allowed.push("POST");
      inputKind = resource === "vpcs" ? "vpc" : resource === "subnets" ? "subnet" : "igw";
    }
  } else if (path.length === 2 && ["vpcs", "subnets", "nacls", "workloads", "internet-gateways"].includes(resource)) {
    if (!uuidPattern.test(resourceId)) return reply({ error: "Resource tidak valid." }, 400);
    kind = resource as OutputKind;
    if (resource !== "internet-gateways") allowed.push("PATCH");
    inputKind = "name";
    if (resource === "vpcs" || resource === "subnets") allowed.push("GET");
    if (resource === "vpcs" || resource === "subnets" || resource === "internet-gateways") allowed.push("DELETE");
  } else if ((path.length === 3 || path.length === 4) && uuidPattern.test(resourceId ?? "") &&
    ((resource === "route-tables" && child === "routes") || (resource === "nacls" && child === "rules"))) {
    kind = child as "routes" | "rules";
    if (path.length === 3) {
      allowed.push("GET", "POST");
      list = method === "GET";
    } else {
      if (!uuidPattern.test(childId)) return reply({ error: "Resource tidak valid." }, 400);
      allowed.push("DELETE", "PUT");
    }
    inputKind = child === "routes" ? "route" : "rule";
  } else return reply({ error: "Resource tidak ditemukan." }, 404);
  if (!allowed.includes(method)) return reply({ error: "Aksi ini belum didukung layanan NETRA." }, 405);

  const upstreamUrl = new URL(backendEndpoint(path.join("/")));
  const vpcId = new URL(request.url).searchParams.get("vpc_id");
  if (method === "GET" && vpcId && ["subnets", "route-tables", "nacls"].includes(resource) && path.length === 1) {
    if (!uuidPattern.test(vpcId)) return reply({ error: "VPC tidak valid." }, 400);
    upstreamUrl.searchParams.set("vpc_id", vpcId);
  }
  let body: string | undefined;
  if (method === "POST" || method === "PUT" || method === "PATCH") {
    try {
      const validation = validateNetworkInput(inputKind!, await request.json());
      if (Object.keys(validation.errors).length)
        return reply({ error: "Periksa field yang ditandai.", fields: validation.errors }, 422);
      body = JSON.stringify(validation.payload);
    } catch { return reply({ error: "Data permintaan tidak valid." }, 400); }
  }
  try {
    const upstream = await fetch(upstreamUrl, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(method === "GET" ? 15_000 : 30_000),
    });
    if (upstream.status === 401) return reply({ error: "Sesi berakhir. Silakan login kembali." }, 401);
    if (!upstream.ok) {
      const status = [400, 403, 404, 409, 422].includes(upstream.status) ? upstream.status : 502;
      let detail: unknown;
      try { detail = (await upstream.json()).detail; } catch { /* Use the fallback below. */ }
      const fields: Record<string, string> = {};
      if (Array.isArray(detail)) for (const item of detail) {
        if (Array.isArray(item?.loc) && typeof item.msg === "string") {
          const field = item.loc.at(-1);
          if (typeof field === "string") fields[field] = item.msg.slice(0, 300);
        }
      }
      return reply({
        error: typeof detail === "string" && status < 500 ? detail.slice(0, 500) : method === "GET" && status >= 500
          ? "Data jaringan belum dapat dimuat. Coba perbarui data."
          : status === 404
          ? "Resource sudah tidak tersedia. Perbarui data dan pilih kembali."
          : status === 409 ? "Konfigurasi bertentangan dengan resource yang sudah ada. Perbarui data lalu periksa kembali."
            : "Konfigurasi belum dapat disimpan. Periksa data dan coba lagi.",
        fields,
      }, status);
    }
    if (upstream.status === 204) return new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store" } });
    const value: unknown = await upstream.json();
    if (list && !Array.isArray(value)) throw new Error("Invalid collection");
    return reply(list ? (value as unknown[]).map((row) => pickOutput(kind, row)) : pickOutput(kind, value), upstream.status);
  } catch {
    return reply({ error: method === "GET"
      ? "Data jaringan belum dapat dimuat. Coba perbarui data."
      : "Hasil perubahan belum dapat dipastikan karena koneksi terputus. Perbarui data sebelum mencoba lagi.", uncertain: method !== "GET" }, 503);
  }
}
