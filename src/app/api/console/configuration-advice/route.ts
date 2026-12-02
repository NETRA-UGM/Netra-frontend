import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { backendEndpoint, sameOrigin, sessionCookie } from "@/lib/backend";
import { parseAdviceRequest, type AiAdvice } from "@/lib/ai-advice";
import { QwenAdviceError, requestQwenAdvice } from "@/lib/qwen-advice";
import { getSubnetAllocation, withValidatedCorrection } from "@/lib/ai-correction";

export const runtime = "nodejs";
export const maxDuration = 60;

const rates = new Map<string, { count: number; expires: number }>();
const cache = new Map<string, { advice: AiAdvice; expires: number }>();
function reply(value: unknown, status = 200) {
  return NextResponse.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) return reply({ error: "Silakan login kembali." }, 401);
  if (!sameOrigin(request)) return reply({ error: "Permintaan tidak diizinkan." }, 403);
  let input;
  try {
    const body = await request.text();
    if (new TextEncoder().encode(body).byteLength > 32000) return reply({ error: "Konfigurasi terlalu panjang." }, 413);
    input = parseAdviceRequest(JSON.parse(body));
  } catch { return reply({ error: "Data analisis konfigurasi tidak valid." }, 400); }
  const correctionRequested = new URL(request.url).searchParams.has("correct");
  if (correctionRequested && !input.field) return reply({ error: "Pilih field yang ditandai sebelum menggunakan Bantuan AI." }, 400);
  const controller = new AbortController();
  const abort = () => controller.abort();
  request.signal.addEventListener("abort", abort, { once: true });
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(45_000)]);
  try {
    const options = { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" as const, redirect: "error" as const, signal };
    const session = await fetch(backendEndpoint("auth/me"), options);
    if (session.status === 401) return reply({ error: "Sesi berakhir. Silakan login kembali." }, 401);
    if (!session.ok) return reply({ error: "Sesi NETRA belum dapat diverifikasi. Coba lagi." }, 503);
    const now = Date.now();
    for (const [key, entry] of cache) if (entry.expires <= now) cache.delete(key);
    for (const [key, entry] of rates) if (entry.expires <= now) rates.delete(key);
    const sessionKey = createHash("sha256").update(token).digest("hex");
    const context: Record<string, unknown> = { unavailable: [] as string[], truncated: [] as string[] };
    async function resource(path: string, fields: string[], list = true) {
      const response = await fetch(backendEndpoint(path), options);
      if (response.status === 401) throw new QwenAdviceError("Sesi berakhir. Silakan login kembali.", 401);
      if (!response.ok) throw new Error("Resource unavailable");
      const body = await response.json();
      const pick = (row: unknown) => {
        if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error("Invalid resource");
        const data = row as Record<string, unknown>;
        return Object.fromEntries(fields.filter((field) => data[field] === null || ["string", "number", "boolean"].includes(typeof data[field])).map((field) => [field, data[field]]));
      };
      if (!list) return pick(body);
      if (!Array.isArray(body)) throw new Error("Invalid collection");
      return body.map(pick);
    }
    if (input.scope.vpcId) {
      const vpcId = input.scope.vpcId;
      try {
        const vpc = await resource(`vpcs/${vpcId}`, ["id", "name", "cidr"], false);
        if (Array.isArray(vpc) || vpc.id !== vpcId) throw new Error("Invalid VPC");
        context.vpc = vpc;
      } catch (cause) {
        if (cause instanceof QwenAdviceError) throw cause;
        return reply({ error: "VPC yang dipilih belum dapat diperiksa. Perbarui data lalu coba lagi." }, 503);
      }
      const jobs = [
        ["subnets", `subnets?vpc_id=${vpcId}`, ["id", "vpc_id", "name", "cidr", "type", "gateway_ip"]],
        ["routeTables", `route-tables?vpc_id=${vpcId}`, ["id", "vpc_id", "subnet_id"]],
        ["nacls", `nacls?vpc_id=${vpcId}`, ["id", "name", "subnet_id"]],
        ["gateways", "internet-gateways", ["id", "vpc_id", "status"]],
      ] as const;
      await Promise.all(jobs.map(async ([name, path, fields]) => {
        try {
          const result = await resource(path, [...fields]);
          if (!Array.isArray(result)) throw new Error("Invalid collection");
          const rows = name === "subnets" || name === "routeTables" || name === "gateways" ? result.filter((row) => row.vpc_id === vpcId) : result;
          context[name] = rows;
        } catch (cause) {
          if (cause instanceof QwenAdviceError) throw cause;
          (context.unavailable as string[]).push(name);
        }
      }));
      const subnets = (context.subnets ?? []) as Record<string, unknown>[];
      context.nacls = ((context.nacls ?? []) as Record<string, unknown>[]).filter((row) => subnets.some((subnet) => subnet.id === row.subnet_id));
      if (input.scope.subnetId && !subnets.some((row) => row.id === input.scope.subnetId)) return reply({ error: "Subnet yang dipilih belum dapat diperiksa dalam VPC ini. Perbarui data." }, 409);
      if (input.scope.subnetId) context.subnet = subnets.find((row) => row.id === input.scope.subnetId);
      const childJobs: Promise<void>[] = [];
      const selectedType = input.scope.resourceType;
      const selectedId = input.scope.resourceId;
      async function child(name: string, path: string, fields: string[]) {
        try { context[name] = await resource(path, fields); }
        catch (cause) { if (cause instanceof QwenAdviceError) throw cause; (context.unavailable as string[]).push(name); }
      }
      if (selectedType === "route_table" && selectedId && ((context.routeTables ?? []) as Record<string, unknown>[]).some((row) => row.id === selectedId)) childJobs.push(child("routes", `route-tables/${selectedId}/routes`, ["id", "destination", "target"]));
      if (selectedType === "nacl" && selectedId && (context.nacls as Record<string, unknown>[]).some((row) => row.id === selectedId)) childJobs.push(child("rules", `nacls/${selectedId}/rules`, ["id", "rule_no", "direction", "protocol", "cidr", "action", "port_from", "port_to"]));
      if (input.scope.subnetId) childJobs.push(child("workloads", "workloads", ["id", "name", "subnet_id", "ip", "status"]));
      await Promise.all(childJobs);
      if (Array.isArray(context.workloads)) context.workloads = context.workloads.filter((row) => row.subnet_id === input.scope.subnetId);
      for (const [name, rows] of Object.entries(context)) if (Array.isArray(rows) && rows.length > 100) { context[name] = rows.slice(0, 100); (context.truncated as string[]).push(name); }
    } else {
      try { context.vpcs = await resource("vpcs", ["id", "name", "cidr"]); }
      catch (cause) { if (cause instanceof QwenAdviceError) throw cause; (context.unavailable as string[]).push("vpcs"); }
      if (Array.isArray(context.vpcs) && context.vpcs.length > 100) { context.vpcs = context.vpcs.slice(0, 100); (context.truncated as string[]).push("vpcs"); }
    }
    if (input.field?.id === "subnet-cidr") {
      context.subnetAllocation = getSubnetAllocation(input, context);
    }
    const cacheKey = createHash("sha256").update(`${sessionKey}:${JSON.stringify(input)}:${JSON.stringify(context)}`).digest("hex");
    const cached = cache.get(cacheKey);
    if (cached && !correctionRequested && !new URL(request.url).searchParams.has("refresh")) return reply({ advice: cached.advice, source: "qwen" });
    const rate = rates.get(sessionKey) ?? { count: 0, expires: now + 60_000 };
    if (rate.count >= 20) return reply({ error: "Terlalu banyak permintaan analisis. Coba lagi sebentar." }, 429);
    rates.set(sessionKey, { ...rate, count: rate.count + 1 });
    const advice = withValidatedCorrection(await requestQwenAdvice(input, context, signal, correctionRequested), input, context, correctionRequested);
    if (cache.size >= 100) cache.delete(cache.keys().next().value!);
    cache.set(cacheKey, { advice, expires: Date.now() + 60_000 });
    return reply({ advice, source: "qwen" });
  } catch (cause) {
    if (cause instanceof QwenAdviceError) return reply({ error: cause.message }, cause.status);
    return reply({ error: "Saran AI belum dapat dimuat karena koneksi terputus atau waktu tunggu habis. Coba lagi." }, 503);
  } finally { controller.abort(); request.signal.removeEventListener("abort", abort); }
}
