// Plays the full game in Chrome with test wallets. Needs: npm run local, npm run dev, and Chrome.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const URL = "http://localhost:3000", OUT = process.env.SHOTS;
const rpc = async (method, params = []) => { const r = await (await fetch("http://127.0.0.1:8545", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) })).json(); if (r.error) throw r.error; return r.result; };
const accounts = await rpc("eth_accounts");
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: ["--no-sandbox"] } : { channel: "chrome" });
async function player(i, viewport = { width: 1360, height: 900 }) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  await page.exposeFunction("__rpc", async (m, p) => { try { return { ok: await rpc(m, p) }; } catch (e) { return { err: e }; } });
  await page.addInitScript((me) => { window.ethereum = { on() {}, request: async ({ method, params = [] }) => {
    if (method === "eth_requestAccounts" || method === "eth_accounts") return [me];
    const r = await window.__rpc(method, params); if (r.err) throw Object.assign(new Error(r.err.message), r.err); return r.ok; } }; }, accounts[i]);
  await page.goto(URL);
  await page.getByRole("button", { name: "Connect wallet", exact: true }).click();
  await page.getByText("You are logged in.").waitFor();
  return page;
}
const shot = async (p, n) => { if (OUT) { await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/${n}.png`, fullPage: true }); } };
const note = (p, t) => p.locator(".note").getByText(t).waitFor({ timeout: 20000 });
async function draw(p, title, seed = 0, cols = ["#2743e3", "#d8343f", "#ffd21f", "#14866d"]) {
  await p.goto(URL); const b = await p.locator(".paper canvas").boundingBox();
  for (let k = 0; k < 4; k++) {
    await p.getByLabel(`Colour ${cols[k]}`).click(); await p.locator(".size input").fill(String(10 + k * 6));
    for (let i = 0; i <= 40; i++) { const t = (i / 40) * Math.PI * 2, r = 0.36 - k * 0.08, x = b.x + b.width * (0.5 + r * Math.cos(t + seed) * (1 + 0.25 * Math.sin((3 + k + seed) * t))), y = b.y + b.height * (0.5 + r * Math.sin(t)); await p.mouse.move(x, y); if (!i) await p.mouse.down(); }
    await p.mouse.up();
  }
  await p.getByLabel("Title").fill(title);
}
const ana = await player(5);
await draw(ana, "Knotted sunrise", 1); await shot(ana, "draw");
await ana.getByRole("button", { name: "Publish drawing" }).click(); await ana.waitForURL(/\/art\/\d+/);
const art = ana.url(); await ana.getByRole("heading", { name: "Knotted sunrise" }).waitFor();
assert.equal(await ana.getByRole("button", { name: /Mint this/ }).count(), 0, "cannot mint before the like target");
const fans = []; for (const i of [6, 7, 8]) fans.push(await player(i));
for (const f of fans) { await f.goto(art); await f.getByRole("button", { name: "Like (1 energy)" }).click(); await note(f, "Liked."); }
assert.ok(await fans[0].getByRole("button", { name: "You liked this" }).isDisabled());
console.log("OK draw, publish, like");
await ana.goto(URL + "/me"); await ana.getByRole("button", { name: "Claim rewards" }).click(); await note(ana, "60 INK claimed."); await shot(ana, "studio");
console.log("OK claim 60 INK (welcome 30 + milestone 30)");
await ana.goto(art); await shot(ana, "ready"); await ana.getByRole("button", { name: "Mint this drawing" }).click(); await note(ana, "Minted as token #1."); await shot(ana, "minted");
console.log("OK mint");
await ana.goto(URL + "/exchange"); await ana.getByLabel("You pay").fill("1"); await shot(ana, "exchange");
await ana.getByRole("button", { name: "Swap POL for INK" }).click(); await note(ana, "Your INK has arrived.");
await ana.getByText("You have", { exact: false }).first().waitFor();
await ana.getByRole("button", { name: "Sell INK" }).click(); await ana.getByLabel("You pay").fill("9999"); await ana.getByText("You do not have that much INK.").waitFor();
await ana.getByLabel("You pay").fill("30"); await ana.getByRole("button", { name: "Swap INK for POL" }).click(); await note(ana, "Your POL has arrived.");
console.log("OK swap both ways");
await ana.goto(URL + "/shop"); await ana.getByRole("button", { name: "Buy for 40 INK" }).click(); await note(ana, "Neon brush unlocked."); await ana.getByRole("button", { name: "Buy for 10 INK" }).click(); await note(ana, "5 canvas charges added."); await shot(ana, "shop");
await ana.goto(art); await ana.getByRole("button", { name: /Feature for/ }).click(); await note(ana, "Featured for 24 hours.");
const bob = fans[0]; await bob.goto(URL + "/me"); await bob.getByRole("button", { name: "Claim rewards" }).click(); await note(bob, "35 INK claimed.");
await bob.goto(art); await bob.getByRole("button", { name: /INK like, worth/ }).click(); await note(bob, "INK like added."); assert.equal((await bob.locator(".likes b").innerText()), "5");
await bob.goto(URL + "/me"); await bob.locator(".ballot").first().click(); await note(bob, "artwork NFT or 50 INK");
await ana.goto(URL + "/me"); await ana.locator(".ballot").first().click(); await note(ana, "Vote saved.");
console.log("OK shop, feature, INK like, theme vote rules");
await draw(ana, "Neon loop", 2.4); await ana.getByRole("button", { name: "Neon" }).click(); await ana.getByRole("button", { name: "Publish drawing" }).click(); await ana.waitForURL(/\/art\/\d+/);
await draw(bob, "Quiet orbit", 4, ["#1fa4d8", "#8a4fd0", "#f27fb2", "#f58220"]); await bob.getByRole("button", { name: "Publish drawing" }).click(); await bob.waitForURL(/\/art\/\d+/);
await ana.goto(URL + "/gallery"); await ana.locator(".art-card").nth(2).waitFor(); await shot(ana, "gallery");
await ana.goto(URL + "/proof"); await ana.getByText("Mint transaction").waitFor(); await shot(ana, "proof");
// Attacks on the server, using Bob's login
const call = (p, path, body) => p.evaluate(async ([path, body]) => { const r = await fetch("/api/" + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); return [r.status, await r.json()]; }, [path, body]);
const id = art.split("/").pop();
assert.equal((await call(bob, `art/${id}/mint`, {}))[0], 403); assert.equal((await call(ana, `art/${id}/like`, {}))[0], 400);
assert.equal((await call(bob, "art", { title: "x", image: "data:image/png;base64,AAAA" }))[0], 400);
assert.equal((await call(bob, "orders", { kind: "constructor" }))[0], 400);
const o = await call(bob, "orders", { kind: "charges" }); await call(bob, "sync", {}); // never paid
assert.equal(o[0], 200); assert.equal((await bob.evaluate(async () => (await (await fetch("/api/me")).json()).charges)), 24);
assert.equal(await bob.evaluate(async () => (await fetch("/api/art/1/like", { method: "POST", headers: { "content-type": "text/plain" }, body: "{}" })).status), 415);
console.log("OK cheating attempts refused");
const phone = await player(9, { width: 390, height: 844 }); await shot(phone, "phone-draw");
for (const x of ["gallery", "exchange", "shop", "me", "proof"]) { await phone.goto(`${URL}/${x}`); await phone.waitForTimeout(500); assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${x} overflows on a phone`); await shot(phone, `phone-${x}`); }
for (const p of [ana, bob, phone]) assert.deepEqual(p.errors, []);
console.log("ALL PASSED"); await browser.close();
