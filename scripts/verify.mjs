// Publishes the contract source code on PolygonScan. Usage: npm run verify -- 137   (or 80002)
import fs from "node:fs";
import { AbiCoder } from "ethers";
const chain = process.argv[2] || "137";
const d = JSON.parse(fs.readFileSync("deployments.json", "utf8"))[chain];
const key = fs.readFileSync(".env.local", "utf8").match(/^ETHERSCAN_API_KEY=(.+)$/m)?.[1].trim();
if (!d?.exchange) throw new Error(`No finished deployment for chain ${chain}`);
if (!key) throw new Error("Add ETHERSCAN_API_KEY to .env.local first (free at etherscan.io/apidashboard)");
const { compiler, input } = JSON.parse(fs.readFileSync("lib/abi/verify-input.json", "utf8"));
const base = `https://api.etherscan.io/v2/api?chainid=${chain}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = false;
for (const [k, name] of [["token", "InkToken"], ["nft", "PaperInkNFT"], ["exchange", "InkExchange"]]) {
  const args = AbiCoder.defaultAbiCoder().encode(d[k].args.map(() => "address"), d[k].args).slice(2);
  const form = new URLSearchParams({ module: "contract", action: "verifysourcecode", apikey: key, codeformat: "solidity-standard-json-input", sourceCode: JSON.stringify(input), contractaddress: d[k].address, contractname: `contracts/${name}.sol:${name}`, compilerversion: compiler, constructorArguements: args });
  let r = await (await fetch(base, { method: "POST", body: form })).json();
  if (r.status === "1") {
    const guid = r.result;
    for (let i = 0; i < 20; i++) { await wait(5000); r = await (await fetch(`${base}&module=contract&action=checkverifystatus&guid=${guid}&apikey=${key}`)).json(); if (!/pending/i.test(r.result)) break; }
  }
  const ok = /verified/i.test(r.result) && !/unable|fail/i.test(r.result);
  failed ||= !ok;
  console.log(`${ok ? "OK    " : "FAILED"} ${name} ${d[k].address}: ${r.result}`);
  await wait(1000);
}
process.exit(failed ? 1 : 0);
