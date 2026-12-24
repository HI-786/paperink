import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { network } from "hardhat";
import { BrowserProvider, ContractFactory, Interface, Signature, ZeroHash, id, parseEther as eth } from "ethers";

const art = (n) => JSON.parse(fs.readFileSync(`lib/abi/${n}.json`, "utf8"));
const REWARD = { Reward: [{ name: "player", type: "address" }, { name: "amount", type: "uint256" }, { name: "claimId", type: "bytes32" }] };
const MINT = { Mint: [{ name: "artist", type: "address" }, { name: "artHash", type: "bytes32" }, { name: "tier", type: "uint8" }, { name: "uri", type: "string" }, { name: "deadline", type: "uint256" }] };
const PERMIT = { Permit: ["owner:address", "spender:address", "value:uint256", "nonce:uint256", "deadline:uint256"].map((x) => ({ name: x.split(":")[0], type: x.split(":")[1] })) };
const FAR = 9999999999n;

async function setup() {
  const conn = await network.create();
  const p = new BrowserProvider(conn.provider, undefined, { cacheTimeout: -1 });
  const [owner, server, ana, bob] = await Promise.all([0, 1, 2, 3].map((i) => p.getSigner(i)));
  const dep = async (n, ...a) => { const c = await new ContractFactory(art(n).abi, art(n).bytecode, owner).deploy(...a); await c.waitForDeployment(); return c; };
  const ink = await dep("InkToken", server.address);
  const nft = await dep("PaperInkNFT", ink.target, server.address);
  const ex = await dep("InkExchange", ink.target, { value: eth("5") });
  await (await ink.transfer(ex.target, eth("200000"))).wait();
  const chainId = (await p.getNetwork()).chainId;
  const inkD = { name: "PaperInk", version: "1", chainId, verifyingContract: ink.target };
  const nftD = { name: "PaperInkNFT", version: "1", chainId, verifyingContract: nft.target };
  const give = async (to, n) => (await ink.transfer(to.address, eth(n))).wait();
  const permit = async (who, spender, value) => Signature.from(await who.signTypedData(inkD, PERMIT, { owner: who.address, spender, value, nonce: await ink.nonces(who.address), deadline: FAR }));
  return { conn, p, owner, server, ana, bob, ink, nft, ex, inkD, nftD, give, permit };
}
const ifaces = ["InkToken", "PaperInkNFT", "InkExchange"].map((n) => new Interface(art(n).abi));
async function reverts(promise, name) {
  try { const tx = await promise; await tx.wait(); } catch (e) {
    const data = JSON.stringify(e, (k, v) => (typeof v === "bigint" ? String(v) : v)) + String(e.message) + String(e.error?.message ?? "") + String(e.info?.error?.data ?? "");
    const sels = ifaces.flatMap((i) => i.getError(name)?.selector ?? []);
    assert.ok(data.includes(name) || sels.some((s) => data.includes(s)), `expected ${name}, got ${data.slice(0, 400)}`);
    return;
  }
  assert.fail(`expected revert ${name}`);
}

test("INK: name, symbol and starting supply", async () => {
  const { ink } = await setup();
  assert.equal(await ink.name(), "PaperInk"); assert.equal(await ink.symbol(), "INK");
  assert.equal(await ink.totalSupply(), eth("1000000"));
});
test("INK: a signed reward pays once, only to its player", async () => {
  const { ink, server, ana, bob, inkD } = await setup();
  const v = { player: ana.address, amount: eth("30"), claimId: id("c1") };
  const sig = await server.signTypedData(inkD, REWARD, v);
  await reverts(ink.connect(bob).claimReward(v.amount, v.claimId, sig), "BadSignature");
  await reverts(ink.connect(ana).claimReward(eth("31"), v.claimId, sig), "BadSignature");
  await (await ink.connect(ana).claimReward(v.amount, v.claimId, sig)).wait();
  assert.equal(await ink.balanceOf(ana.address), eth("30"));
  await reverts(ink.connect(ana).claimReward(v.amount, v.claimId, sig), "AlreadyClaimed");
});
test("INK: a player cannot sign their own reward", async () => {
  const { ink, ana, inkD } = await setup();
  const v = { player: ana.address, amount: eth("1"), claimId: id("x") };
  await reverts(ink.connect(ana).claimReward(v.amount, v.claimId, await ana.signTypedData(inkD, REWARD, v)), "BadSignature");
});
test("INK: the daily reward cap holds", async () => {
  const { ink, server, ana, inkD } = await setup();
  const v = { player: ana.address, amount: eth("20001"), claimId: id("big") };
  await reverts(ink.connect(ana).claimReward(v.amount, v.claimId, await server.signTypedData(inkD, REWARD, v)), "DailyCapReached");
});
test("INK: spending burns once per order and records payment", async () => {
  const { ink, ana, give } = await setup(); await give(ana, "50");
  await (await ink.connect(ana).spend(eth("10"), id("o1"))).wait();
  assert.equal(await ink.balanceOf(ana.address), eth("40"));
  assert.equal(await ink.orderPayment(ana.address, id("o1")), eth("10"));
  assert.equal(await ink.totalSupply(), eth("999990"));
  await reverts(ink.connect(ana).spend(eth("10"), id("o1")), "AlreadyPaid");
});
test("NFT: approved art mints, charges INK and records the artist", async () => {
  const { ink, nft, server, ana, bob, nftD, give, permit } = await setup(); await give(ana, "50");
  const v = { artist: ana.address, artHash: id("art"), tier: 1, uri: "ipfs://x", deadline: FAR };
  const sig = await server.signTypedData(nftD, MINT, v);
  const p = await permit(ana, nft.target, eth("50"));
  await reverts(nft.connect(bob).mint(v.artHash, 1, v.uri, FAR, sig), "BadSignature");
  await reverts(nft.connect(ana).mint(v.artHash, 2, v.uri, FAR, sig), "BadSignature");
  await (await nft.connect(ana).mintWithPermit(v.artHash, 1, v.uri, FAR, sig, eth("50"), FAR, p.v, p.r, p.s)).wait();
  assert.equal(await nft.ownerOf(1), ana.address); assert.equal(await nft.tokenURI(1), "ipfs://x");
  assert.equal(await nft.artistOf(1), ana.address); assert.equal(await nft.tierOf(1), 1n);
  assert.equal(await ink.balanceOf(ana.address), 0n);
  const [to, amt] = await nft.royaltyInfo(1, 1000); assert.equal(to, ana.address); assert.equal(amt, 50n);
  await reverts(nft.connect(ana).mint(v.artHash, 1, v.uri, FAR, sig), "AlreadyMinted");
  await (await nft.connect(ana).transferFrom(ana.address, bob.address, 1)).wait();
  assert.equal(await nft.ownerOf(1), bob.address); assert.equal(await nft.artistOf(1), ana.address);
});
test("NFT: expired approvals and unpaid mints fail", async () => {
  const { nft, server, ana, nftD } = await setup();
  const v = { artist: ana.address, artHash: id("a"), tier: 0, uri: "u", deadline: 1n };
  await reverts(nft.connect(ana).mint(v.artHash, 0, "u", 1n, await server.signTypedData(nftD, MINT, v)), "Expired");
  v.deadline = FAR;
  await reverts(nft.connect(ana).mint(v.artHash, 0, "u", FAR, await server.signTypedData(nftD, MINT, v)), "ERC20InsufficientAllowance");
  assert.equal(await nft.totalMinted(), 0n);
});
test("Exchange: buy INK with POL, then sell it back minus 2%", async () => {
  const { p, ink, ex, ana, permit } = await setup();
  await (await ex.connect(ana).buyInk(eth("100"), { value: eth("1") })).wait();
  assert.equal(await ink.balanceOf(ana.address), eth("100"));
  assert.equal(await p.getBalance(ex.target), eth("6"));
  const s = await permit(ana, ex.target, eth("100"));
  await (await ex.connect(ana).sellInkWithPermit(eth("100"), eth("0.98"), FAR, s.v, s.r, s.s)).wait();
  assert.equal(await ink.balanceOf(ana.address), 0n);
  assert.equal(await p.getBalance(ex.target), eth("5.02"));
});
test("Exchange: price protection, empty reserve and daily limits", async () => {
  const { ink, ex, ana, bob, give } = await setup(); await give(ana, "900"); await give(bob, "900");
  await reverts(ex.connect(ana).buyInk(eth("101"), { value: eth("1") }), "PriceMoved");
  await reverts(ex.connect(ana).buyInk(0, { value: 0 }), "ZeroAmount");
  await (await ink.connect(ana).approve(ex.target, eth("900"))).wait();
  await reverts(ex.connect(ana).sellInk(eth("201"), 0), "DailyLimit");
  await (await ex.connect(ana).sellInk(eth("200"), 0)).wait();
  assert.equal(await ex.sellAllowance(ana.address), 0n);
  await reverts(ex.connect(ana).sellInk(eth("1"), 0), "DailyLimit");
  assert.equal(await ex.sellAllowance(bob.address), eth("200"));
  await (await ex.withdrawPol(eth("3"))).wait();
  await (await ink.connect(bob).approve(ex.target, eth("900"))).wait();
  await reverts(ex.connect(bob).sellInk(eth("100"), 0), "NotEnoughPol");
});
test("Admin functions are owner-only and pausing stops swaps", async () => {
  const { ink, nft, ex, ana } = await setup();
  for (const c of [() => ink.connect(ana).setSigner(ana.address), () => nft.connect(ana).setMintFee(0, 0), () => ex.connect(ana).withdrawPol(1), () => ex.connect(ana).withdrawInk(1), () => ex.connect(ana).setSettings(1, 0, 0, 0), () => ex.connect(ana).pause()])
    await reverts(c(), "OwnableUnauthorizedAccount");
  await reverts(ex.setSettings(100, 1001, 1, 1), "BadSettings");
  await (await ex.pause()).wait();
  await reverts(ex.connect(ana).buyInk(0, { value: 1 }), "EnforcedPause");
});
