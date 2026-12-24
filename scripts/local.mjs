// A free practice blockchain on this computer, with the contracts already deployed.
// Usage: npm run local            (optional: npm run local -- 0xYourWallet  to receive practice coins)
import fs from "node:fs";
import { spawn } from "node:child_process";
import { ContractFactory, JsonRpcProvider, Wallet, parseEther, isAddress } from "ethers";
const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]));
const art = (n) => JSON.parse(fs.readFileSync(`lib/abi/${n}.json`, "utf8"));
const node = spawn(process.execPath, ["node_modules/hardhat/dist/src/cli.js", "node", "--port", "8545"], { stdio: ["ignore", "ignore", "inherit"] });
process.on("exit", () => node.kill());
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => process.exit());
node.on("exit", () => process.exit(1));
const p = new JsonRpcProvider("http://127.0.0.1:8545", 31337, { staticNetwork: true, cacheTimeout: -1 });
for (let i = 0; ; i++) { try { await p.send("eth_blockNumber", []); break; } catch (e) { if (i > 60) throw e; await new Promise((r) => setTimeout(r, 500)); } }
fs.rmSync("data/chain-31337", { recursive: true, force: true }); // a new chain needs a new gallery
const owner = await p.getSigner(0), signer = new Wallet(env.SERVER_SIGNER_KEY).address;
const put = async (n, args, o = {}) => { const c = await new ContractFactory(art(n).abi, art(n).bytecode, owner).deploy(...args, o); await c.waitForDeployment(); return { c, address: await c.getAddress(), tx: c.deploymentTransaction().hash, args }; };
const token = await put("InkToken", [signer]), nft = await put("PaperInkNFT", [token.address, signer]), exchange = await put("InkExchange", [token.address], { value: parseEther("5") });
const stock = await token.c.transfer(exchange.address, parseEther("200000")); await stock.wait();
const pick = ({ address, tx, args }) => ({ address, tx, args });
const all = JSON.parse(fs.readFileSync("deployments.json", "utf8"));
all[31337] = { owner: owner.address, signer, token: pick(token), nft: pick(nft), exchange: pick(exchange), stockTx: stock.hash };
fs.writeFileSync("deployments.json", JSON.stringify(all, null, 2) + "\n");
for (const w of process.argv.slice(2).filter(isAddress)) { await (await owner.sendTransaction({ to: w, value: parseEther("100") })).wait(); console.log("Sent 100 practice POL to", w); }
console.log("Practice chain ready at http://127.0.0.1:8545. Keep this window open.");
