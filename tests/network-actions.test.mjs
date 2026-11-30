import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const filename = fileURLToPath(new URL("../src/lib/network-actions.ts", import.meta.url));
const compiled = new Module(filename);
compiled._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename);
const { networkRowActions, scopeWorkloadConnections } = compiled.exports;
const subnets = [{ id: "public-a", vpc_id: "vpc-a" }, { id: "private-a", vpc_id: "vpc-a" }, { id: "public-b", vpc_id: "vpc-b" }];
const workloads = [{ id: "detached", subnet_id: null }, { id: "on-public-a", subnet_id: "public-a" }, { id: "on-private-a", subnet_id: "private-a" }, { id: "on-b", subnet_id: "public-b" }];

test("VPC and gateway workload actions stay within their VPC", () => {
  for (const resource of [{ collection: "vpcs", id: "vpc-a" }, { collection: "internet-gateways", id: "igw-a", vpcId: "vpc-a" }]) {
    const scoped = scopeWorkloadConnections(resource, subnets, workloads);
    assert.deepEqual(scoped.subnets.map((row) => row.id), ["public-a", "private-a"]);
    assert.deepEqual(scoped.attachable.map((row) => row.id), ["detached"]);
    assert.deepEqual(scoped.detachable.map((row) => row.id), ["on-public-a", "on-private-a"]);
  }
});

test("subnet, route table, and NACL detach never affects workloads on another subnet", () => {
  for (const collection of ["subnets", "route-tables", "nacls"]) {
    const scoped = scopeWorkloadConnections({ collection, id: "resource", vpcId: "vpc-a", subnetId: "public-a" }, subnets, workloads);
    assert.deepEqual(scoped.subnets.map((row) => row.id), ["public-a"]);
    assert.deepEqual(scoped.detachable.map((row) => row.id), ["on-public-a"]);
  }
  const inconsistent = scopeWorkloadConnections({ collection: "route-tables", id: "rt", vpcId: "vpc-a", subnetId: "public-b" }, subnets, workloads);
  assert.deepEqual(inconsistent.subnets, []);
  assert.deepEqual(inconsistent.detachable, []);
});

test("missing scopes do not fall back to all subnets or workloads", () => {
  const resource = { collection: "nacls", id: "missing" };
  const scoped = scopeWorkloadConnections(resource, subnets, workloads);
  assert.deepEqual(scoped.subnets, []);
  assert.deepEqual(scoped.detachable, []);
  for (const kind of ["attach", "detach"]) assert.ok(networkRowActions(resource).find((action) => action.kind === kind).reason);
});

test("delete availability follows the live resource API without deleting dependencies", () => {
  for (const collection of ["vpcs", "subnets", "internet-gateways", "route-tables", "nacls"]) {
    const actions = networkRowActions({ collection, id: "row", vpcId: "vpc-a", subnetId: "public-a" });
    assert.equal(!!actions.find((action) => action.kind === "delete").reason, ["route-tables", "nacls"].includes(collection));
    assert.equal(actions.find((action) => action.kind === "attach").reason, undefined);
    assert.equal(actions.find((action) => action.kind === "detach").reason, undefined);
  }
});

test("Configure applies to route tables and NACLs and requires their VPC context", () => {
  for (const collection of ["vpcs", "subnets", "internet-gateways", "route-tables", "nacls"]) {
    const resource = { collection, id: "row", vpcId: "vpc-a", subnetId: "public-a" };
    const configure = networkRowActions(resource).find((action) => action.kind === "configure");
    if (["route-tables", "nacls"].includes(collection)) {
      assert.ok(configure);
      assert.equal(configure.reason, undefined);
      assert.ok(networkRowActions({ ...resource, vpcId: undefined }).find((action) => action.kind === "configure").reason);
    } else assert.equal(configure, undefined);
  }
});
