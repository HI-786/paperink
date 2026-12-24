// Compiles contracts/ and saves ABI + bytecode in lib/abi (committed, so players never need this step).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const solc = createRequire(import.meta.url)("solc");
const names = ["InkToken", "PaperInkNFT", "InkExchange"];
const sources = {};
function add(key) {
  if (sources[key]) return;
  const file = key.startsWith("@") ? path.join("node_modules", key) : key;
  const content = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  sources[key] = { content };
  for (const m of content.matchAll(/^\s*import\s[^;]*?["']([^"']+)["'];/gm))
    add(m[1].startsWith(".") ? path.posix.join(path.posix.dirname(key), m[1]) : m[1]);
}
names.forEach((n) => add(`contracts/${n}.sol`));
const input = {
  language: "Solidity",
  sources,
  settings: {
    optimizer: { enabled: true, runs: 200 },
    evmVersion: "cancun",
    outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } },
  },
};
const out = JSON.parse(solc.compile(JSON.stringify(input)));
const errors = (out.errors || []).filter((e) => e.severity === "error");
for (const e of out.errors || []) console.log(e.formattedMessage);
if (errors.length) process.exit(1);
for (const n of names) {
  const c = out.contracts[`contracts/${n}.sol`][n];
  fs.writeFileSync(`lib/abi/${n}.json`, JSON.stringify({ abi: c.abi, bytecode: "0x" + c.evm.bytecode.object }));
}
fs.writeFileSync("lib/abi/verify-input.json", JSON.stringify({ compiler: "v" + solc.version().replace(".Emscripten.clang", ""), input }));
console.log("Compiled", names.join(", "), "with solc", solc.version());
