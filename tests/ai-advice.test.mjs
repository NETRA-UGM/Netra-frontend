import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import Module from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const modules = new Map();
let token = "advice-session";
function load(filename) {
  if (modules.has(filename)) return modules.get(filename).exports;
  const compiled = new Module(filename);
  modules.set(filename, compiled);
  compiled.require = (specifier) => {
    if (specifier === "server-only") return {};
    if (specifier === "next/headers") return { cookies: async () => ({ get: () => token ? { value: token } : undefined }) };
    if (specifier === "next/server") return { NextResponse: { json: (value, options) => Response.json(value, options) } };
    if (specifier.startsWith("node:")) return Module.createRequire(import.meta.url)(specifier);
    return load(specifier.startsWith("@/") ? path.join(root, "src", specifier.slice(2) + ".ts") : path.resolve(path.dirname(filename), specifier + ".ts"));
  };
  compiled._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
  return compiled.exports;
}
const { parseAdviceRequest, parseAiAdvice, summarizeAiAdvice } = load(path.join(root, "src/lib/ai-advice.ts"));
const { validateAiCorrection, withValidatedCorrection, getSubnetAllocation } = load(path.join(root, "src/lib/ai-correction.ts"));
const { subnetAllocation } = load(path.join(root, "src/lib/subnet-allocation.ts"));
const { POST } = load(path.join(root, "src/app/api/console/configuration-advice/route.ts"));
const V = "11111111-1111-4111-8111-111111111111", S = "33333333-3333-4333-8333-333333333333";
const input = { field: { id: "subnet-cidr", label: "IPv4 CIDR Block", value: "10.200.0.1/24", error: "CIDR harus dimulai pada alamat jaringan." }, scope: { vpcId: V, resourceType: "subnet", draft: { name: "public-a", cidr: "10.200.0.1/24", type: "public" } } };
const fixtureAdvice = { title: "Analisis dari model", explanation: "MODEL_ONLY_EXPLANATION", suggestions: ["MODEL_ONLY_SUGGESTION"] };
let providerStatus = 200, providerContent = JSON.stringify(fixtureAdvice), expired = false;
let subnets = [{ id: S, vpc_id: V, name: "existing", cidr: "10.200.2.0/24", type: "public", gateway_ip: "10.200.2.1" }];
let vpcs = [{ id: V, name: "VPC-test-2", cidr: "10.200.0.0/16" }];
const calls = [];
const backendCalls = [];
const originalFetch = globalThis.fetch;
const originalEnv = { BACKEND_URL: process.env.BACKEND_URL, QWEN_API_KEY: process.env.QWEN_API_KEY, QWEN_BASE_URL: process.env.QWEN_BASE_URL, QWEN_MODEL: process.env.QWEN_MODEL };
process.env.BACKEND_URL = "https://netra.example";
process.env.QWEN_API_KEY = "test-qwen-sentinel";
process.env.QWEN_BASE_URL = "https://qwen.example/compatible-mode/v1";
process.env.QWEN_MODEL = "qwen3.8-omni-flash";
globalThis.fetch = async (url, options) => {
  const target = new URL(url);
  if (target.hostname === "qwen.example") {
    assert.equal(options.headers.Authorization, "Bearer test-qwen-sentinel");
    assert.equal(options.redirect, "error");
    const body = JSON.parse(options.body);
    assert.equal(body.model, "qwen3.8-omni-flash");
    calls.push(body);
    if (providerStatus !== 200) return Response.json({ error: { message: "test-qwen-sentinel", code: "ProviderError" } }, { status: providerStatus });
    return Response.json({ choices: [{ finish_reason: "stop", message: { content: providerContent } }] });
  }
  backendCalls.push({ path: target.pathname, method: options.method ?? "GET" });
  assert.equal(options.headers.Authorization, `Bearer ${token}`);
  if (target.pathname.endsWith("/auth/me")) return Response.json({}, { status: expired ? 401 : 200 });
  if (target.pathname.endsWith(`/vpcs/${V}`)) return Response.json({ id: V, name: "VPC-test-2", cidr: "10.200.0.0/16", ignoredSecret: "do-not-send" });
  if (target.pathname.endsWith("/vpcs")) return Response.json(vpcs);
  if (target.pathname.endsWith("/subnets")) return Response.json(subnets);
  if (/route-tables|nacls|internet-gateways|workloads/.test(target.pathname)) return Response.json([]);
  throw new Error("Unexpected fetch " + target.pathname);
};
const request = (body = input, query = "", origin = "https://frontend.example") => POST(new Request(`https://frontend.example/api/console/configuration-advice${query}`, { method: "POST", headers: { Origin: origin, Host: "frontend.example", "Content-Type": "application/json" }, body: JSON.stringify(body) }));

test("AI request validation allows draft data but strips credentials and arbitrary destinations", () => {
  const parsed = parseAdviceRequest({ ...input, apiKey: "ignored", scope: { ...input.scope, vpcCidr: "forged", providerUrl: "https://evil.example" } });
  assert.deepEqual(parsed.scope, input.scope);
  for (const body of [{ scope: { vpcId: "invalid" } }, { field: { id: "x", label: "X", value: "x".repeat(4001) } }, { scope: { draft: { data: { nested: true } } } }]) assert.throws(() => parseAdviceRequest(body));
  assert.throws(() => parseAiAdvice({ explanation: "missing title", suggestions: [] }));
  assert.throws(() => parseAiAdvice({ title: "X", explanation: "X", suggestions: [123] }));
});

test("only valid corrections for the active field and complete inventory can be applied", () => {
  const context = { vpc: { cidr: "10.200.0.0/16" }, subnets, unavailable: [], truncated: [] };
  assert.equal(validateAiCorrection(input, "10.200.0.0/24", context), true);
  for (const value of ["10.200.0.1/24", "192.168.0.0/24", "10.200.2.0/24"]) assert.equal(validateAiCorrection(input, value, context), false);
  assert.equal(validateAiCorrection(input, "10.200.0.0/24", { ...context, unavailable: ["subnets"] }), false);
  assert.equal(validateAiCorrection(input, "10.200.0.0/24", { ...context, truncated: ["subnets"] }), false);
  assert.equal(validateAiCorrection({ ...input, field: { ...input.field, error: "" } }, "10.200.0.0/24", context), false);
  const advice = { ...fixtureAdvice, correction: { value: "10.200.0.0/24" } };
  assert.deepEqual(withValidatedCorrection(advice, input, context), advice);
  assert.deepEqual(withValidatedCorrection({ ...advice, correction: { value: "10.200.2.0/24" } }, input, context), fixtureAdvice);
  assert.deepEqual(parseAiAdvice(advice).correction, advice.correction);
  for (const correction of [{}, { value: 42 }, { value: "x".repeat(4001) }]) assert.throws(() => parseAiAdvice({ ...fixtureAdvice, correction }));
});

test("corrections preserve route and NACL constraints and never fix gateway infrastructure by changing a field", () => {
  const route = { field: { id: "route-destination", error: "invalid", value: "10.0.0.1/24" }, scope: { draft: {} } };
  const context = { routes: [{ id: "route", destination: "10.0.0.0/24" }] };
  assert.equal(validateAiCorrection(route, "10.0.0.0/24", context), false);
  assert.equal(validateAiCorrection(route, "10.0.1.0/24", context), true);
  assert.equal(validateAiCorrection(route, "10.0.1.0/24", {}), false);
  const rule = { field: { id: "rule-port-to", error: "range", value: "80" }, scope: { draft: { rule_no: "100", direction: "inbound", protocol: "tcp", cidr: "0.0.0.0/0", action: "allow", port_from: "100", port_to: "80" } } };
  assert.equal(validateAiCorrection(rule, "100", {}), true);
  assert.equal(validateAiCorrection(rule, "99", {}), false);
  assert.equal(validateAiCorrection(rule, "65536", {}), false);
  assert.equal(validateAiCorrection({ ...rule, field: { id: "workload-gateway", value: "", error: "inactive" } }, "active", {}), false);
});

test("subnet allocation distinguishes a full VPC from an out-of-range input and a block that is too large", () => {
  const vpc = "10.200.0.0/16";
  assert.deepEqual(subnetAllocation(vpc, [{ cidr: "10.200.0.0/16" }], "10.0.0.0/24"), { status: "full", vpcCidr: vpc, prefix: 24 });
  assert.equal(subnetAllocation(vpc, [{ cidr: "10.200.0.0/17" }, { cidr: "10.200.128.0/17" }], "10.0.0.0/24").status, "full");
  assert.deepEqual(subnetAllocation(vpc, [{ cidr: "10.200.0.0/17" }], "10.0.0.0/24"), { status: "available", vpcCidr: vpc, prefix: 24, candidate: "10.200.128.0/24" });
  assert.deepEqual(subnetAllocation(vpc, [], "10.200.5.1/24"), { status: "available", vpcCidr: vpc, prefix: 24, candidate: "10.200.5.0/24" });
  assert.equal(subnetAllocation("10.200.0.0/24", [{ cidr: "10.200.0.0/25" }], "10.0.0.0/24").status, "prefix_unavailable");
  assert.equal(subnetAllocation(vpc, [{ cidr: "invalid" }], "10.0.0.0/24").status, "unknown");
  assert.equal(subnetAllocation(vpc, [{ cidr: "10.201.0.0/16" }], "10.0.0.0/24").status, "unknown");
  assert.equal(subnetAllocation("0.0.0.0/0", [], "0.0.0.0/0").candidate, "0.0.0.0/0");
});

test("a full VPC with no valid alternatives never inserts an overlapping correction", () => {
  const context = { vpc: { cidr: "10.200.0.0/16" }, subnets: [{ cidr: "10.200.0.0/16", name: "tatatata" }] };
  const result = withValidatedCorrection({ ...fixtureAdvice, correction: { value: "10.200.1.0/24" } }, input, context);
  assert.equal(result.correction, undefined);
  assert.equal(result.blocker.code, "subnet_space_exhausted");
  assert.match(result.blocker.message, /Tidak ada CIDR kosong/);
  assert.equal(getSubnetAllocation(input, { ...context, truncated: ["subnets"] }).status, "unknown");
  assert.equal(getSubnetAllocation(input, { ...context, unavailable: ["subnets"] }).status, "unknown");
  assert.equal(getSubnetAllocation(input, { ...context, subnets: [{}] }).status, "unknown");
});

test("takeover fills a validated CIDR even when model advice has no structured replacement", () => {
  const request = { ...input, field: { ...input.field, value: "10.0.0.0/24" } };
  const context = { vpc: { cidr: "10.200.0.0/16" }, subnets: [{ cidr: "10.200.0.0/24" }] };
  assert.deepEqual(withValidatedCorrection(fixtureAdvice, request, context, true).correction, { value: "10.200.1.0/24" });
  assert.equal(withValidatedCorrection(fixtureAdvice, request, context).correction, undefined);
});

test("CIDR takeover preserves the selected VPC even when another VPC has space", async () => {
  const originalSubnets = subnets, originalVpcs = vpcs;
  const otherVpcId = "22222222-2222-4222-8222-222222222222";
  try {
    vpcs = [...vpcs, { id: otherVpcId, name: "available-vpc", cidr: "10.201.0.0/16" }];
    subnets = [{ id: S, vpc_id: V, cidr: "10.200.0.0/16" }, { id: "44444444-4444-4444-8444-444444444444", vpc_id: otherVpcId, cidr: "10.201.0.0/24" }];
    const response = await request(input, "?correct=1");
    assert.equal(response.status, 200);
    const { advice } = await response.json();
    assert.equal(advice.correction, undefined);
    assert.equal(advice.blocker.code, "subnet_space_exhausted");
    assert.ok(backendCalls.every(call => call.method === "GET"));
    assert.equal(parseAiAdvice({ ...fixtureAdvice, correction: { value: "10.201.1.0/24", vpcId: otherVpcId } }).correction, undefined);
  } finally { subnets = originalSubnets; vpcs = originalVpcs; }
});

test("AI receives computed subnet availability and a full VPC returns a blocker from authenticated data", async () => {
  const originalSubnets = subnets;
  try {
    subnets = [{ id: S, vpc_id: V, cidr: "10.200.0.0/16", name: "tatatata" }];
    const response = await request(input, "?correct=1");
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.advice.correction, undefined);
    assert.equal(result.advice.blocker.code, "subnet_space_exhausted");
    assert.equal(JSON.parse(calls.at(-1).messages[1].content).resources.subnetAllocation.status, "full");
  } finally { subnets = originalSubnets; }
});

test("name, selection and workload IP corrections respect their field and resource boundaries", () => {
  const field = (id, value = "invalid") => ({ field: { id, value, error: "invalid" }, scope: { vpcId: V } });
  assert.equal(validateAiCorrection(field("workload-name"), "web-01", {}), true);
  assert.equal(validateAiCorrection(field("workload-name"), "web@01", {}), false);
  const context = { vpcs: [{ id: V }], subnets: [{ id: S, vpc_id: V }] };
  assert.equal(validateAiCorrection(field("workload-vpc"), V, context), true);
  assert.equal(validateAiCorrection(field("workload-vpc"), S, context), false);
  assert.equal(validateAiCorrection(field("workload-subnet"), S, context), true);
  assert.equal(validateAiCorrection(field("workload-subnet"), S, { subnets: [{ id: S, vpc_id: "another-vpc" }] }), false);
  const ipContext = { subnet: { id: S, cidr: "10.200.2.0/24", gateway_ip: "10.200.2.1" }, workloads: [{ subnet_id: S, ip: "10.200.2.10" }] };
  const ip = field("workload-attach-ip");
  assert.equal(validateAiCorrection(ip, "10.200.2.20", ipContext), true);
  assert.equal(validateAiCorrection(ip, "", ipContext), true);
  for (const value of ["10.200.2.0", "10.200.2.1", "10.200.2.10", "10.200.2.255", "192.168.1.2"]) assert.equal(validateAiCorrection(ip, value, ipContext), false);
  assert.equal(validateAiCorrection(ip, "10.200.2.20", { ...ipContext, unavailable: ["workloads"] }), false);
});

test("proxy includes only corrections validated against authenticated resource inventory", async () => {
  providerContent = JSON.stringify({ ...fixtureAdvice, correction: { value: "10.200.0.0/24" } });
  let response = await request(input, "?refresh=1");
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).advice.correction, { value: "10.200.0.0/24" });
  providerContent = JSON.stringify({ ...fixtureAdvice, correction: { value: "10.200.2.0/24" } });
  response = await request(input, "?refresh=1");
  assert.equal(response.status, 200);
  assert.equal((await response.json()).advice.correction, undefined);
  providerContent = JSON.stringify(fixtureAdvice);
});

test("Bantuan AI requests a fresh correction when cached advice contains only text", async () => {
  const body = { field: { id: "vpc-cidr", label: "IPv4 CIDR", value: "10.50.0.1/16", error: "CIDR harus dimulai pada alamat jaringan." }, scope: { draft: { cidr: "10.50.0.1/16" } } };
  assert.equal((await request(body)).status, 200);
  const count = calls.length;
  providerContent = JSON.stringify({ ...fixtureAdvice, correction: { value: "10.50.0.0/16" } });
  const response = await request(body, "?correct=1");
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).advice.correction, { value: "10.50.0.0/16" });
  assert.equal(calls.length, count + 1);
  assert.equal(JSON.parse(calls.at(-1).messages[1].content).correctionRequested, true);
  assert.match(calls.at(-1).messages[0].content, /Pengguna telah menekan Bantuan AI/);
  assert.equal((await request({ scope: {} }, "?correct=1")).status, 400);
  providerContent = JSON.stringify(fixtureAdvice);
});

test("AI proxy rejects unauthenticated, cross-origin, invalid and expired requests before calling Qwen", async () => {
  const count = calls.length;
  token = ""; assert.equal((await request()).status, 401); token = "advice-session";
  assert.equal((await request(input, "", "https://evil.example")).status, 403);
  assert.equal((await request({ scope: { vpcId: "invalid" } })).status, 400);
  assert.equal((await request({ field: { id: "x", label: "X", value: "x".repeat(35000) } })).status, 413);
  expired = true; assert.equal((await request()).status, 401); expired = false;
  assert.equal(calls.length, count);
});

test("proxy returns model text and sends real scoped resources without browser-forged VPC data or tokens", async () => {
  const response = await request({ ...input, scope: { ...input.scope, vpcCidr: "10.0.0.0/8" } }, "?refresh=1");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /no-store/);
  assert.deepEqual(await response.json(), { advice: fixtureAdvice, source: "qwen" });
  const modelInput = JSON.parse(calls.at(-1).messages[1].content);
  assert.equal(modelInput.resources.vpc.cidr, "10.200.0.0/16");
  assert.equal(modelInput.request.field.value, "10.200.0.1/24");
  assert.equal(modelInput.resources.subnets[0].cidr, "10.200.2.0/24");
  assert.doesNotMatch(JSON.stringify(calls.at(-1)), /advice-session|test-qwen-sentinel|do-not-send/);
  assert.ok(backendCalls.every(call => call.method === "GET"));
});

test("cache reuses only identical context; changed subnet inventory and explicit retry request fresh model advice", async () => {
  const count = calls.length;
  assert.equal((await request()).status, 200);
  assert.equal(calls.length, count);
  subnets = [...subnets, { id: "44444444-4444-4444-8444-444444444444", vpc_id: V, name: "new", cidr: "10.200.0.0/24" }];
  assert.equal((await request()).status, 200);
  assert.equal(calls.length, count + 1);
  assert.equal((await request(input, "?refresh=1")).status, 200);
  assert.equal(calls.length, count + 2);
});

test("provider failures, malformed responses and credential echoes never become local fallback suggestions", async () => {
  providerStatus = 401;
  let response = await request(input, "?refresh=1");
  assert.equal(response.status, 502);
  assert.doesNotMatch(await response.text(), /test-qwen-sentinel|MODEL_ONLY|suggestions/);
  providerStatus = 429;
  response = await request(input, "?refresh=1");
  assert.equal(response.status, 429);
  assert.doesNotMatch(await response.text(), /test-qwen-sentinel|suggestions/);
  providerStatus = 200; providerContent = "not json";
  response = await request(input, "?refresh=1");
  assert.equal(response.status, 502);
  assert.doesNotMatch(await response.text(), /suggestions/);
  providerContent = JSON.stringify({ ...fixtureAdvice, explanation: "test-qwen-sentinel" });
  response = await request(input, "?refresh=1");
  assert.equal(response.status, 502);
  assert.doesNotMatch(await response.text(), /test-qwen-sentinel/);
  providerContent = JSON.stringify(fixtureAdvice);
});

test("unsaved VPC drafts can be analyzed; a subnet from another VPC is refused", async () => {
  assert.equal((await request({ field: { id: "vpc-cidr", label: "VPC CIDR", value: "10.200.0.1/16" }, scope: { draft: { name: "new", cidr: "10.200.0.1/16" } } })).status, 200);
  assert.equal(JSON.parse(calls.at(-1).messages[1].content).resources.vpcs[0].cidr, "10.200.0.0/16");
  const count = calls.length;
  assert.equal((await request({ ...input, scope: { ...input.scope, subnetId: "99999999-9999-4999-8999-999999999999" } })).status, 409);
  assert.equal(calls.length, count);
});

test("summarizeAiAdvice keeps short advice unchanged and truncates lengthy explanations or extra suggestions", () => {
  const short = summarizeAiAdvice({
    title: "Subnet belum dipilih",
    explanation: "Pilih subnet dalam VPC aktif.",
    suggestions: ["Pilih subnet public-a.", "Pastikan Internet Gateway aktif."],
  });
  assert.equal(short.truncated, false);
  assert.equal(short.explanation, "Pilih subnet dalam VPC aktif.");
  assert.deepEqual(short.suggestions, ["Pilih subnet public-a.", "Pastikan Internet Gateway aktif."]);

  const long = summarizeAiAdvice({
    title: "Analisis CIDR panjang",
    explanation: "Kalimat pertama menjelaskan masalah. Kalimat kedua memberi alasan utama. Kalimat ketiga seharusnya disembunyikan saat mode ringkas.",
    suggestions: [
      "Langkah pertama yang ringkas.",
      "Langkah kedua yang cukup panjang sehingga harus dipotong rapi pada batas kata sebelum melewati seratus sepuluh karakter di panel.",
      "Langkah ketiga tidak langsung ditampilkan.",
    ],
  });
  assert.equal(long.truncated, true);
  assert.equal(long.explanation, "Kalimat pertama menjelaskan masalah. Kalimat kedua memberi alasan utama.");
  assert.equal(long.suggestions.length, 2);
  assert.equal(long.suggestions[0], "Langkah pertama yang ringkas.");
  assert.ok(long.suggestions[1].endsWith("…"));
  assert.ok(long.suggestions[1].length <= 111);

  const modelSummarized = parseAiAdvice({
    title: "IGW belum aktif",
    summary: {
      explanation: "Subnet public belum terhubung ke IGW aktif.",
      suggestions: ["Aktifkan IGW dan rute default 0.0.0.0/0."],
    },
    explanation: "Subnet public-a berada di vpc-lab yang belum memiliki Internet Gateway berstatus active. Selain itu route table belum mengarah ke igw.",
    suggestions: [
      "Buat Internet Gateway baru di vpc-lab.",
      "Tambahkan rute 0.0.0.0/0 ke target igw.",
      "Pastikan NACL tidak memblokir port workload.",
    ],
  });
  const summarized = summarizeAiAdvice(modelSummarized);
  assert.equal(summarized.truncated, true);
  assert.equal(summarized.explanation, "Subnet public belum terhubung ke IGW aktif.");
  assert.deepEqual(summarized.suggestions, ["Aktifkan IGW dan rute default 0.0.0.0/0."]);
  assert.throws(() => parseAiAdvice({ title: "X", explanation: "X", suggestions: [], summary: { explanation: "S", suggestions: [123] } }));
});

test.after(() => {
  globalThis.fetch = originalFetch;
  for (const [name, value] of Object.entries(originalEnv)) { if (value === undefined) delete process.env[name]; else process.env[name] = value; }
});
