import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import Module from "node:module";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import ts from "typescript";

function compile(filename) {
  const compiled = new Module(filename);
  compiled.require = (specifier) => compile(path.resolve(path.dirname(filename), `${specifier}.ts`));
  compiled._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
  return compiled.exports;
}
const { workloadAddressErrors, fieldIncidents, scopeAssistanceIssues } = compile(fileURLToPath(new URL("../src/lib/configuration-guidance.ts", import.meta.url)));
const subnet = { id: "s1", vpc_id: "v1", cidr: "10.0.1.0/24", gateway_ip: "10.0.1.1" };

test("workload attachment permits automatic IP assignment and unused host addresses", () => {
  assert.deepEqual(workloadAddressErrors(subnet, "", []), {});
  assert.deepEqual(workloadAddressErrors(subnet, "10.0.1.20", []), {});
  assert.ok(workloadAddressErrors(undefined, "", []).subnet_id);
});

test("both workload attachment forms reject invalid, reserved, out-of-range, and occupied addresses", () => {
  for (const ip of ["invalid", "010.0.1.20", "10.0.1.0", "10.0.1.255", "10.0.1.1", "10.0.2.20"]) {
    assert.ok(workloadAddressErrors(subnet, ip, []).ip, ip);
  }
  assert.ok(workloadAddressErrors(subnet, "10.0.1.20", [{ subnet_id: "s1", ip: "10.0.1.20" }]).ip);
  assert.deepEqual(workloadAddressErrors(subnet, "10.0.1.20", [{ subnet_id: "s2", ip: "10.0.1.20" }]), {});
});

test("resource diagnoses mark their selectors without marking unrelated draft fields", () => {
  const issues = [
    { id: "r1", field: "subnet", resourceType: "route_table", resourceId: "t1" },
    { id: "r2", field: "subnet", resourceType: "route_table", resourceId: "t2" },
    { id: "n1", field: "subnet", resourceType: "nacl", resourceId: "n1" },
    { id: "s1", field: "subnet", resourceType: "subnet", resourceId: "s1" },
    { id: "g1", field: "gateway", resourceType: "gateway", resourceId: "g1" },
  ];
  assert.deepEqual(fieldIncidents("route-table", issues, "t1").map((row) => row.id), ["r1"]);
  assert.deepEqual(fieldIncidents("network-acl", issues, "n1").map((row) => row.id), ["n1"]);
  assert.deepEqual(fieldIncidents("workload-attach-subnet", issues, "s1").map((row) => row.id), ["s1"]);
  assert.deepEqual(fieldIncidents("gateway-status-g1", issues, "g1").map((row) => row.id), ["g1"]);
  for (const field of ["route-destination", "route-target", "rule-cidr", "rule-port-from", "resource-rename"]) {
    assert.deepEqual(fieldIncidents(field, issues), [], field);
  }
});

test("sidebars contain diagnoses for their selected resource and new subnets do not inherit existing subnet diagnoses", () => {
  const issues = [
    { id: "v1", field: "vpc", resourceType: "vpc", resourceId: "v1" },
    { id: "s1", field: "subnet", resourceType: "subnet", resourceId: "s1" },
    { id: "t1", field: "subnet", resourceType: "route_table", resourceId: "t1" },
    { id: "t2", field: "subnet", resourceType: "route_table", resourceId: "t2" },
    { id: "n1", field: "subnet", resourceType: "nacl", resourceId: "n1" },
    { id: "g1", field: "gateway", resourceType: "internet_gateway", resourceId: "g1" },
  ];
  for (const [resourceType, resourceId, expected] of [["route_table", "t1", "t1"], ["nacl", "n1", "n1"], ["gateway", "g1", "g1"]]) {
    assert.deepEqual(scopeAssistanceIssues(issues, { resourceType, resourceId, subnetId: "s1" }).map((issue) => issue.id), [expected]);
  }
  assert.deepEqual(scopeAssistanceIssues(issues, { resourceType: "subnet", vpcId: "v1" }).map((issue) => issue.id), ["v1"]);
});

