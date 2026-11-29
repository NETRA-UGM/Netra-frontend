import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const filename = fileURLToPath(new URL("../src/lib/vpc-details.ts", import.meta.url));
const compiled = new Module(filename);
compiled.paths = Module._nodeModulePaths(path.dirname(filename));
compiled._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename);
const { scopeVpcResources, vpcDetailHref, networkConfigurationHref } = compiled.exports;

test("VPC details include only resources associated with the selected VPC", () => {
  const scope = scopeVpcResources("vpc-a", {
    subnets: [{ id: "subnet-a", vpc_id: "vpc-a", name: "same-name" }, { id: "subnet-b", vpc_id: "vpc-b", name: "same-name" }],
    tables: [{ id: "table-a", vpc_id: "vpc-a", subnet_id: "subnet-a" }, { id: "table-b", vpc_id: "vpc-b", subnet_id: "subnet-b" }, { id: "inconsistent-table", vpc_id: "vpc-a", subnet_id: "subnet-b" }],
    gateways: [{ id: "gateway-a", vpc_id: "vpc-a" }, { id: "gateway-b", vpc_id: "vpc-b" }],
    nacls: [{ id: "nacl-a", subnet_id: "subnet-a" }, { id: "nacl-b", subnet_id: "subnet-b" }],
    workloads: [{ id: "workload-a", subnet_id: "subnet-a" }, { id: "workload-b", subnet_id: "subnet-b" }, { id: "detached", subnet_id: null }],
  });
  for (const [key, id] of Object.entries({ subnets: "subnet-a", tables: "table-a", gateways: "gateway-a", nacls: "nacl-a", workloads: "workload-a" }))
    assert.deepEqual(scope[key].map((row) => row.id), [id]);
});
test("an empty VPC never inherits unrelated subnet ACLs or workloads", () => {
  const scope = scopeVpcResources("empty-vpc", { subnets: [{ id: "other", vpc_id: "other-vpc" }], tables: [], gateways: [], nacls: [{ id: "acl", subnet_id: "other" }], workloads: [{ id: "workload", subnet_id: "other" }] });
  assert.deepEqual(scope, { subnets: [], tables: [], gateways: [], nacls: [], workloads: [] });
});
test("detail and configuration links preserve the VPC and selected resource context", () => {
  assert.equal(vpcDetailHref("vpc-id"), "/VPC-lite/vpcs/vpc-id");
  assert.equal(vpcDetailHref("vpc-id", "subnets"), "/VPC-lite/vpcs/vpc-id?tab=subnets");
  const table = new URL(networkConfigurationHref("vpc-id", "route-tables", "table-id"), "https://netra.invalid");
  assert.equal(table.searchParams.get("vpc"), "vpc-id");
  assert.equal(table.searchParams.get("step"), "route-tables");
  assert.equal(table.searchParams.get("table"), "table-id");
  assert.equal(table.searchParams.has("nacl"), false);
  const acl = new URL(networkConfigurationHref("vpc-id", "nacls", "acl-id"), "https://netra.invalid");
  assert.equal(acl.searchParams.get("nacl"), "acl-id");
});
