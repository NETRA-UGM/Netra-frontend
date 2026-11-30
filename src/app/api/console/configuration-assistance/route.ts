import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { backendEndpoint, sessionCookie } from "@/lib/backend";
import { uuidPattern } from "@/lib/network-contract";
import { incidentConfigurationIssues, type ConfigurationIncident, type ConfigurationRemediation } from "@/lib/configuration-assistance";

function reply(value: unknown, status = 200) {
  return NextResponse.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: Request) {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) return reply({ error: "Silakan login kembali." }, 401);
  const query = new URL(request.url).searchParams;
  const vpcId = query.get("vpc_id") ?? "";
  const subnetId = query.get("subnet_id") || undefined;
  if (!uuidPattern.test(vpcId) || (subnetId && !uuidPattern.test(subnetId))) return reply({ error: "VPC atau subnet tidak valid." }, 400);
  const controller = new AbortController();
  const abort = () => controller.abort();
  request.signal.addEventListener("abort", abort, { once: true });
  try {
    async function collection(path: string): Promise<Record<string, unknown>[]> {
      const response = await fetch(backendEndpoint(path), {
        headers: { Authorization: `Bearer ${token}` }, cache: "no-store", redirect: "error",
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]),
      });
      if (!response.ok) throw Object.assign(new Error("Saran AI belum dapat dimuat. Coba lagi."), { status: response.status });
      const rows: unknown = await response.json();
      if (!Array.isArray(rows) || !rows.every((row) => row && typeof row === "object" && !Array.isArray(row))) throw new Error("Respons saran AI tidak valid.");
      return rows;
    }
    const [incidents, tables, nacls, gateways] = await Promise.all([
      collection(`incidents?vpc_id=${vpcId}`), collection(`route-tables?vpc_id=${vpcId}`),
      collection(`nacls?vpc_id=${vpcId}`), collection("internet-gateways"),
    ]);
    // Narrow to selected resources before loading diagnoses from the AI service.
    const context = { vpcId, subnetId,
      gatewayIds: gateways.filter((row) => row.vpc_id === vpcId).map((row) => String(row.id)),
      routeTableIds: tables.filter((row) => row.vpc_id === vpcId && row.subnet_id === subnetId).map((row) => String(row.id)),
      naclIds: nacls.filter((row) => row.subnet_id === subnetId).map((row) => String(row.id)),
    };
    const validIncidents = incidents.filter((row) => ["id", "vpc_id", "resource_type", "resource_id", "category", "status"].every((key) => typeof row[key] === "string") && uuidPattern.test(String(row.id)) && (row.symptom === null || typeof row.symptom === "string") && (row.resolved_at === null || typeof row.resolved_at === "string")) as ConfigurationIncident[];
    const relevantIds = new Set(incidentConfigurationIssues({ ...context, incidents: validIncidents, remediations: [] }).map((issue) => issue.id));
    const remediations = (await Promise.all([...relevantIds].map((id) => collection(`remediations?incident_id=${id}`)))).flat()
      .filter((row) => typeof row.id === "string" && typeof row.incident_id === "string" && typeof row.status === "string" && (row.diagnosis === null || typeof row.diagnosis === "string") && (row.plan === null || Array.isArray(row.plan))) as ConfigurationRemediation[];
    return reply({ issues: incidentConfigurationIssues({ ...context, incidents: validIncidents, remediations }) });
  } catch (cause) {
    controller.abort();
    const unauthorized = cause instanceof Error && "status" in cause && cause.status === 401;
    return reply({ error: unauthorized ? "Sesi berakhir. Silakan login kembali." : "Saran AI belum dapat dimuat. Coba lagi." }, unauthorized ? 401 : 503);
  } finally {
    request.signal.removeEventListener("abort", abort);
  }
}
