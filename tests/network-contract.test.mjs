import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import Module from "node:module";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import ts from "typescript";

const filename = fileURLToPath(new URL("../src/lib/network-contract.ts", import.meta.url));
const compiled = new Module(filename);
compiled.paths = Module._nodeModulePaths(path.dirname(filename));
compiled._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, filename);
const { cidrError, subnetCidrError, validateNetworkInput, nameError } = compiled.exports;
const vpcId = "12345678-1234-1234-1234-123456789abc";

test("IPv4 ranges reject malformed addresses and host addresses", () => {
  for (const cidr of ["", "10.0.0.256/24", "10.0.0.0/33", "10.0.0.1/24", "::/0", "010.0.0.0/8"]) assert.ok(cidrError(cidr), cidr);
  for (const cidr of ["0.0.0.0/0", "10.0.0.0/16", "255.255.255.255/32"]) assert.equal(cidrError(cidr), "", cidr);
});
test("subnets must fit the selected VPC and cannot overlap existing subnets", () => {
  const existing = [{ cidr: "10.0.1.0/24" }];
  assert.equal(subnetCidrError("10.0.2.0/24", "10.0.0.0/16", existing), "");
  assert.ok(subnetCidrError("10.1.0.0/24", "10.0.0.0/16", existing));
  assert.ok(subnetCidrError("10.0.1.0/25", "10.0.0.0/16", existing));
  assert.ok(subnetCidrError("10.0.0.0/23", "10.0.0.0/16", existing));
  assert.equal(subnetCidrError("10.0.0.0/24", "10.0.0.0/16", existing), "");
});
test("only documented fields are sent for VPCs, subnets, and internet gateways", () => {
  assert.deepEqual(validateNetworkInput("vpc", { name: " lab ", cidr: "10.0.0.0/16", tags: { env: "test" } }), { payload: { name: "lab", cidr: "10.0.0.0/16" }, errors: {} });
  assert.deepEqual(validateNetworkInput("igw", { vpc_id: vpcId, name: "ignored", source_route_table: "ignored" }), { payload: { vpc_id: vpcId }, errors: {} });
  assert.ok(validateNetworkInput("subnet", { vpc_id: "not-an-id", name: "lab", cidr: "10.0.1.0/24", type: "other" }).errors.type);
  assert.ok(validateNetworkInput("subnet", { vpc_id: "not-an-id", name: "lab", cidr: "10.0.1.0/24", type: "public" }).errors.vpc_id);
});
test("resource names respect the API pattern and length", () => {
  assert.equal(nameError("netra_lab-01.test"), "");
  assert.ok(nameError("/invalid")); assert.ok(nameError("a".repeat(101))); assert.ok(nameError("   "));
});
test("live NameUpdate requests rename resources without changing their network fields", () => {
  assert.deepEqual(validateNetworkInput("name", { name: " updated-name ", cidr: "10.0.0.0/8", vpc_id: vpcId, tags: { env: "lab" } }), {
    payload: { name: "updated-name" }, errors: {},
  });
  for (const name of ["", "/invalid", "a".repeat(101), null]) assert.ok(validateNetworkInput("name", { name }).errors.name);
});
test("routes accept only local and igw targets", () => {
  for (const target of ["local", "igw"]) assert.deepEqual(validateNetworkInput("route", { destination: "0.0.0.0/0", target }).errors, {});
  assert.ok(validateNetworkInput("route", { destination: "0.0.0.0/0", target: "nat" }).errors.target);
});
const rule = { rule_no: 100, direction: "inbound", protocol: "tcp", cidr: "10.0.0.0/16", action: "allow", port_from: 80, port_to: 80 };
test("NACL rules validate rule numbers, protocol, direction, action, and port ranges", () => {
  assert.deepEqual(validateNetworkInput("rule", rule).errors, {});
  for (const rule_no of [0, 32767, 1.5, "100"]) assert.ok(validateNetworkInput("rule", { ...rule, rule_no }).errors.rule_no);
  for (const [key, value] of [["protocol", "http"], ["direction", "both"], ["action", "drop"], ["port_from", -1], ["port_to", 65536]]) assert.ok(validateNetworkInput("rule", { ...rule, [key]: value }).errors[key]);
  assert.ok(validateNetworkInput("rule", { ...rule, port_from: 100, port_to: 80 }).errors.port_to);
  assert.ok(validateNetworkInput("rule", { ...rule, port_from: null }).errors.port_to);
});
test("all ports are nullable and portless protocols do not retain TCP ports", () => {
  assert.deepEqual(validateNetworkInput("rule", { ...rule, port_from: null, port_to: null }).errors, {});
  const value = validateNetworkInput("rule", { ...rule, protocol: "icmp" });
  assert.deepEqual(value.errors, {}); assert.equal(value.payload.port_from, null); assert.equal(value.payload.port_to, null);
});
