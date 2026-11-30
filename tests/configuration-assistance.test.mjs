import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import Module from "node:module";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import ts from "typescript";

const filename = fileURLToPath(new URL("../src/lib/configuration-assistance.ts", import.meta.url));
const compiled = new Module(filename);
compiled.paths = Module._nodeModulePaths(path.dirname(filename));
compiled._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename);
const { localConfigurationIssues, incidentConfigurationIssues } = compiled.exports;
const vpc = { id: "v1", name: "lab", cidr: "10.0.0.0/16" };
const subnet = { id: "s1", vpc_id: "v1", name: "public-a", cidr: "10.0.1.0/24", type: "public" };
const context = { vpcId: "v1", subnetId: "s1", gatewayIds: ["g1"], routeTableIds: ["t1"], naclIds: ["n1"] };
const incident = { id: "i1", vpc_id: "v1", resource_type: "subnet", resource_id: "s1", category: "missing_route", symptom: "Missing default route", status: "open", resolved_at: null };

test("invalid fields clear as inputs are corrected; untouched fields stay neutral", () => {
  assert.deepEqual(localConfigurationIssues({ name: "", gateways: [], checked: {} }), []);
  const checked = { name: true, vpc: true, subnet: true };
  assert.deepEqual(localConfigurationIssues({ name: "/invalid", gateways: [], checked }).map((row) => row.field), ["name", "vpc", "subnet"]);
  assert.deepEqual(localConfigurationIssues({ name: "web-01", vpc, subnet, gateways: [{ id: "g1", vpc_id: "v1", status: "active" }], checked }), []);
});

test("only public subnets with no active gateway in their own VPC get a gateway issue", () => {
  const input = { name: "web-01", vpc, subnet, checked: {}, gateways: [{ id: "g2", vpc_id: "v2", status: "active" }] };
  assert.equal(localConfigurationIssues(input)[0].field, "gateway");
  assert.equal(localConfigurationIssues({ ...input, gateways: [{ id: "g1", vpc_id: "v1", status: "inactive" }] }).length, 1);
  assert.deepEqual(localConfigurationIssues({ ...input, subnet: { ...subnet, type: "private" } }), []);
});

test("AI diagnosis and textual plan steps come from the matching incident", () => {
  const remediations = [{ id: "r1", incident_id: "i1", diagnosis: "Default route points to local instead of igw.", status: "pending_approval", plan: ["Check the route table.", { description: "Set the default route target to igw." }, { command: "internal-only" }] }];
  const [issue] = incidentConfigurationIssues({ ...context, incidents: [incident], remediations });
  assert.equal(issue.field, "subnet");
  assert.equal(issue.source, "ai");
  assert.equal(issue.message, remediations[0].diagnosis);
  assert.deepEqual(issue.suggestions, ["Check the route table.", "Set the default route target to igw."]);
});

test("resolved, unrelated VPC/subnet/workload incidents never mark the selected fields", () => {
  const incidents = [
    { ...incident, resolved_at: "2026-11-30T00:00:00Z" }, { ...incident, status: "resolved" },
    { ...incident, status: "closed" }, { ...incident, vpc_id: "v2" },
    { ...incident, resource_id: "s2" }, { ...incident, resource_type: "workload" },
  ];
  assert.deepEqual(incidentConfigurationIssues({ ...context, incidents, remediations: [] }), []);
});

test("route table, NACL and gateway incidents map only through selected resource associations", () => {
  const incidents = [
    { ...incident, id: "i-route", resource_type: "route_table", resource_id: "t1" },
    { ...incident, id: "i-nacl", resource_type: "nacl", resource_id: "n1" },
    { ...incident, id: "i-gateway", resource_type: "internet_gateway", resource_id: "g1" },
    { ...incident, id: "other-route", resource_type: "route_table", resource_id: "t2" },
  ];
  assert.deepEqual(incidentConfigurationIssues({ ...context, incidents, remediations: [] }).map((issue) => [issue.id, issue.field]), [["i-route", "subnet"], ["i-nacl", "subnet"], ["i-gateway", "gateway"]]);
  const [routeIssue, naclIssue] = incidentConfigurationIssues({ ...context, incidents, remediations: [] });
  assert.match(routeIssue.href, /step=route-tables.*table=t1/);
  assert.match(naclIssue.href, /step=nacls.*nacl=n1/);
});

test("missing or rejected diagnoses use the incident symptom with an explicit pending message", () => {
  const [issue] = incidentConfigurationIssues({ ...context, incidents: [incident], remediations: [{ incident_id: "i1", status: "rejected", diagnosis: "Outdated diagnosis", plan: [] }] });
  assert.equal(issue.message, incident.symptom);
  assert.equal(issue.source, "validation");
  assert.match(issue.suggestions[0], /belum tersedia/);
});
