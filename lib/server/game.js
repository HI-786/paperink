// All game rules that must not be trusted to the browser.
import crypto from "node:crypto";
import { keccak256, parseEther } from "ethers";
import { CHAIN, CHAIN_ID, DEPLOYMENT, isDeployed, RULES, SHOP, THEMES, TIERS, tierFor } from "../config";
import { UserError } from "./auth";
import { balances, read, signMint, signReward } from "./chain";
import { db } from "./db";

const newId = () => "0x" + crypto.randomBytes(32).toString("hex");
const COLS = "id, artist, title, hash, likes, token_id, minted_tier, mint_tx, created_at, (boosted_until > now()) IS TRUE AS boosted";
const intId = (v) => { const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > 2147483647) throw new UserError("That drawing does not exist.", 404); return n; };

async function refill(q, wallet) {
  await q("UPDATE players SET energy=$2, energy_day=CURRENT_DATE WHERE wallet=$1 AND energy_day < CURRENT_DATE", [wallet, RULES.dailyEnergy]);
}

// ---------- Drawings ----------
export async function publish(wallet, title, image) {
  title = String(title || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 60);
  if (!title) throw new UserError("Give your drawing a title.");
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(image || ""));
  const png = m && Buffer.from(m[1], "base64");
  const isPng = png && png.length > 33 && png.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) && png.subarray(12, 16).toString() === "IHDR";
  if (!isPng || png.readUInt32BE(16) !== RULES.canvas || png.readUInt32BE(20) !== RULES.canvas) throw new UserError("That drawing could not be read. Draw it on the PaperInk canvas.");
  if (png.length > 1_500_000) throw new UserError("That drawing is too large to publish.");
  const { tx } = await db();
  return tx(async (q) => {
    const [p] = await q("UPDATE players SET charges=charges-1 WHERE wallet=$1 AND charges>0 RETURNING charges", [wallet]);
    if (!p) throw new UserError("You have no canvas charges left. Buy more in the shop.");
    const [a] = await q("INSERT INTO art (artist,title,hash,png) VALUES ($1,$2,$3,$4) ON CONFLICT (hash) DO NOTHING RETURNING id", [wallet, title, keccak256(png), png]);
    if (!a) throw new UserError("This exact drawing is already in the gallery.");
    return { id: a.id };
  });
}
export async function gallery(sort, artist) {
  const { q } = await db();
  const order = sort === "new" ? "id DESC" : "likes DESC, id DESC";
  return artist
    ? q(`SELECT ${COLS} FROM art WHERE artist=$1 ORDER BY id DESC LIMIT 100`, [artist])
    : q(`SELECT ${COLS} FROM art ORDER BY boosted DESC, ${order} LIMIT 60`);
}
export async function artwork(id, wallet) {
  const { q } = await db();
  const [a] = await q(`SELECT ${COLS} FROM art WHERE id=$1`, [intId(id)]);
  if (!a) throw new UserError("That drawing does not exist.", 404);
  const [v] = wallet ? await q("SELECT weight FROM votes WHERE art_id=$1 AND wallet=$2", [a.id, wallet]) : [];
  return { ...a, myVote: v?.weight || 0 };
}
export async function image(id) {
  const { q } = await db();
  const [a] = await q("SELECT png FROM art WHERE id=$1", [intId(id)]);
  if (!a) throw new UserError("That drawing does not exist.", 404);
  return Buffer.from(a.png);
}

// ---------- Likes, milestones and curator bonuses ----------
async function applyLike(q, wallet, artId, weight) {
  const [a] = await q("SELECT id, artist, title, likes FROM art WHERE id=$1 FOR UPDATE", [artId]);
  if (!a) throw new UserError("That drawing does not exist.", 404);
  if (a.artist === wallet) throw new UserError("You cannot like your own drawing.");
  const [old] = await q("SELECT weight FROM votes WHERE art_id=$1 AND wallet=$2", [artId, wallet]);
  const gain = weight - (old?.weight || 0);
  if (gain <= 0) throw new UserError("You already liked this drawing.");
  await q("INSERT INTO votes (art_id,wallet,weight) VALUES ($1,$2,$3) ON CONFLICT (art_id,wallet) DO UPDATE SET weight=$3", [artId, wallet, weight]);
  const likes = a.likes + gain;
  await q("UPDATE art SET likes=$2 WHERE id=$1", [artId, likes]);
  for (const [i, t] of TIERS.entries()) {
    if (a.likes >= t.likes || likes < t.likes) continue;
    const add = (w, n, why, key) => q("INSERT INTO rewards (wallet,amount,reason,once_key) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING", [w, n, why, key]);
    await add(a.artist, t.artistReward, `"${a.title}" reached ${t.likes} likes`, `art:${artId}:${i}`);
    for (const v of await q("SELECT wallet FROM votes WHERE art_id=$1 ORDER BY id LIMIT $2", [artId, t.curators]))
      await add(v.wallet, RULES.curatorBonus, `Early like on "${a.title}"`, `curator:${artId}:${i}:${v.wallet}`);
  }
  return likes;
}
export async function like(wallet, id) {
  const { tx } = await db();
  return tx(async (q) => {
    await refill(q, wallet);
    const [p] = await q("UPDATE players SET energy=energy-1 WHERE wallet=$1 AND energy>0 RETURNING energy", [wallet]);
    if (!p) throw new UserError("You are out of energy. It refills tomorrow.");
    return { likes: await applyLike(q, wallet, intId(id), 1), energy: p.energy };
  });
}

// ---------- Shop orders, paid by burning INK ----------
export async function createOrder(wallet, kind, artId) {
  needContracts();
  const item = Object.hasOwn(SHOP, kind) && SHOP[kind];
  if (!item) throw new UserError("That item is not in the shop.");
  const art = item.needsArt ? await artwork(artId, wallet) : null;
  const { q } = await db();
  if (item.brush) {
    const [p] = await q("SELECT brushes FROM players WHERE wallet=$1", [wallet]);
    if (p.brushes.split(",").includes(kind)) throw new UserError("You already own this brush.");
  }
  if (kind === "inkvote" && art.artist === wallet) throw new UserError("You cannot like your own drawing.");
  if (kind === "inkvote" && art.myVote >= RULES.inkVoteWeight) throw new UserError("You already gave this drawing an INK like.");
  if (kind === "boost" && art.boosted) throw new UserError("This drawing is already featured.");
  await sync(wallet);
  // Reuse an unpaid order, so a retry can never charge twice.
  const [open] = await q("SELECT id, price FROM orders WHERE wallet=$1 AND kind=$2 AND art_id IS NOT DISTINCT FROM $3 AND NOT done ORDER BY created_at DESC LIMIT 1", [wallet, kind, art?.id ?? null]);
  if (open && open.price === item.price) return open;
  const id = newId();
  await q("INSERT INTO orders (id,wallet,kind,art_id,price) VALUES ($1,$2,$3,$4,$5)", [id, wallet, kind, art?.id ?? null, item.price]);
  return { id, price: item.price };
}
async function deliver(order) {
  const { tx } = await db();
  await tx(async (q) => {
    const [o] = await q("UPDATE orders SET done=true WHERE id=$1 AND NOT done RETURNING *", [order.id]);
    if (!o) return;
    if (o.kind === "charges") await q("UPDATE players SET charges=charges+5 WHERE wallet=$1", [o.wallet]);
    else if (o.kind === "boost") await q("UPDATE art SET boosted_until=GREATEST(COALESCE(boosted_until,now()),now()) + interval '24 hours' WHERE id=$1", [o.art_id]);
    else if (o.kind === "inkvote") await applyLike(q, o.wallet, o.art_id, RULES.inkVoteWeight);
    else await q("UPDATE players SET brushes=trim(both ',' from brushes || ',' || $2) WHERE wallet=$1", [o.wallet, o.kind]);
  });
}

/** Checks the blockchain for anything this player paid, claimed or minted, then records it. */
export async function sync(wallet) {
  const { q } = await db();
  const orders = await q("SELECT id, price FROM orders WHERE wallet=$1 AND NOT done ORDER BY created_at DESC LIMIT 20", [wallet]);
  const claims = await q("SELECT id FROM claims WHERE wallet=$1 AND NOT done", [wallet]);
  const arts = await q("SELECT id, hash FROM art WHERE artist=$1 AND uri IS NOT NULL AND token_id IS NULL", [wallet]);
  if (!orders.length && !claims.length && !arts.length) return;
  const r = await read(async ({ ink, nft }) => {
    const minted = await Promise.all(arts.map(async (a) => { const t = Number(await nft.tokenOfArt(a.hash)); return { id: a.id, t, tier: t ? Number(await nft.tierOf(t)) : null }; }));
    return { paid: await Promise.all(orders.map((o) => ink.orderPayment(wallet, o.id))), used: await Promise.all(claims.map((c) => ink.claimUsed(c.id))), minted };
  });
  for (const [i, o] of orders.entries()) if (r.paid[i] >= parseEther(String(o.price))) await deliver(o);
  for (const [i, c] of claims.entries()) if (r.used[i]) await q("UPDATE claims SET done=true WHERE id=$1", [c.id]);
  for (const m of r.minted) if (m.t) await q("UPDATE art SET token_id=$2, minted_tier=$3 WHERE id=$1", [m.id, m.t, m.tier]);
}

// ---------- Rewards ----------
const needContracts = () => { if (!isDeployed) throw new UserError(`The contracts are not on ${CHAIN.name} yet, so this is not available.`, 503); };
export async function claim(wallet) {
  needContracts();
  await sync(wallet);
  const { tx } = await db();
  const c = await tx(async (q) => {
    await q("SELECT 1 FROM players WHERE wallet=$1 FOR UPDATE", [wallet]);
    const [open] = await q("SELECT id, amount FROM claims WHERE wallet=$1 AND NOT done LIMIT 1", [wallet]);
    if (open) return open; // finish this one first
    const [{ n }] = await q("SELECT COALESCE(sum(amount),0)::int AS n FROM rewards WHERE wallet=$1 AND claim_id IS NULL", [wallet]);
    if (!n) throw new UserError("You have no rewards to claim yet.");
    const id = newId();
    await q("INSERT INTO claims (id,wallet,amount) VALUES ($1,$2,$3)", [id, wallet, n]);
    await q("UPDATE rewards SET claim_id=$2 WHERE wallet=$1 AND claim_id IS NULL", [wallet, id]);
    return { id, amount: n };
  });
  return { ...c, signature: await signReward(wallet, c.amount, c.id) };
}

// ---------- Minting ----------
const attrs = (a, tier) => ({ name: a.title, description: "A drawing made and liked by players of PaperInk.", attributes: [{ trait_type: "Tier", value: TIERS[tier].name }, { trait_type: "Artist", value: a.artist }] });
async function pin(blob, name) {
  const form = new FormData();
  form.append("network", "public"); form.append("name", name); form.append("file", blob, name);
  const r = await fetch("https://uploads.pinata.cloud/v3/files", { method: "POST", headers: { Authorization: `Bearer ${process.env.PINATA_JWT}` }, body: form, signal: AbortSignal.timeout(25000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.data?.cid) { console.error("Pinata upload failed:", r.status, JSON.stringify(j).slice(0, 300)); throw new UserError("The image could not be saved to IPFS. Try again.", 502); }
  return `ipfs://${j.data.cid}`;
}
export async function prepareMint(wallet, id, origin) {
  needContracts();
  await sync(wallet);
  const a = await artwork(id, wallet);
  if (a.artist !== wallet) throw new UserError("Only the artist can mint this drawing.", 403);
  if (a.token_id) throw new UserError("This drawing is already minted.");
  const tier = tierFor(a.likes);
  if (tier < 0) throw new UserError(`This drawing needs ${TIERS[0].likes} likes before you can mint it.`);
  if (CHAIN_ID === 137 && !process.env.PINATA_JWT) throw new UserError("Minting on mainnet needs PINATA_JWT, so images are kept on IPFS.", 503);
  const { q } = await db();
  let [{ uri, uri_tier }] = await q("SELECT uri, uri_tier FROM art WHERE id=$1", [a.id]);
  if (!uri || uri_tier !== tier || (process.env.PINATA_JWT && !uri.startsWith("ipfs://"))) {
    if (process.env.PINATA_JWT) {
      const img = await pin(new Blob([await image(a.id)], { type: "image/png" }), `paperink-${a.id}.png`);
      uri = await pin(new Blob([JSON.stringify({ ...attrs(a, tier), image: img })], { type: "application/json" }), `paperink-${a.id}-${tier}.json`);
    } else uri = `${origin}/api/art/${a.id}/metadata?tier=${tier}`;
    await q("UPDATE art SET uri=$2, uri_tier=$3 WHERE id=$1", [a.id, uri, tier]);
  }
  const fee = await read(({ nft }) => nft.mintFee(tier));
  const v = { artist: wallet, artHash: a.hash, tier, uri, deadline: Math.floor(Date.now() / 1000) + 3600 };
  return { ...v, fee: String(fee), signature: await signMint(v) };
}
export async function metadata(id, tier, origin) {
  const a = await artwork(id);
  const t = a.minted_tier ?? Math.min(2, Math.max(0, Number(tier) || 0));
  return { ...attrs(a, t), image: `${origin}/api/art/${a.id}/image` };
}
export async function recordMint(wallet, id, hash) {
  await sync(wallet);
  const a = await artwork(id);
  if (/^0x[0-9a-f]{64}$/i.test(String(hash)) && a.token_id && a.artist === wallet) {
    // Keep the hash only if that transaction really minted this drawing.
    const ok = await read(async ({ p, nft }) => {
      const r = await p.getTransactionReceipt(hash);
      return Boolean(r?.logs.some((l) => l.address.toLowerCase() === DEPLOYMENT.nft.address.toLowerCase() && nft.interface.parseLog(l)?.name === "ArtMinted" && l.topics[3] === a.hash));
    });
    if (ok) { const { q } = await db(); await q("UPDATE art SET mint_tx=$2 WHERE id=$1", [a.id, hash]); }
  }
  return artwork(id, wallet);
}

// ---------- Weekly theme vote ----------
const week = () => Math.floor((Date.now() / 864e5 + 3) / 7); // weeks start on Monday, UTC
export async function theme(wallet) {
  const { q } = await db();
  const w = week();
  const [win] = await q("SELECT theme, count(*)::int AS n FROM theme_votes WHERE week=$1 GROUP BY theme ORDER BY n DESC, theme LIMIT 1", [w - 1]);
  const now = win ? win.theme : w % THEMES.length;
  const counts = await q("SELECT theme, count(*)::int AS n FROM theme_votes WHERE week=$1 GROUP BY theme", [w]);
  const [mine] = wallet ? await q("SELECT theme FROM theme_votes WHERE week=$1 AND wallet=$2", [w, wallet]) : [];
  return { current: THEMES[now], mine: mine?.theme ?? null, options: THEMES.map((name, i) => ({ i, name, votes: counts.find((c) => c.theme === i)?.n || 0 })).filter((o) => o.i !== now) };
}
export async function voteTheme(wallet, choice) {
  const t = await theme(wallet);
  if (!t.options.some((o) => o.i === choice)) throw new UserError("Pick one of the listed themes.");
  const b = await balances(wallet);
  if (!b.nfts && Number(b.ink) < RULES.themeMinInk) throw new UserError(`Hold an artwork NFT or ${RULES.themeMinInk} INK to vote.`);
  const { q } = await db();
  await q("INSERT INTO theme_votes (week,wallet,theme) VALUES ($1,$2,$3) ON CONFLICT (week,wallet) DO UPDATE SET theme=$3", [week(), wallet, choice]);
  return theme(wallet);
}

// ---------- Player ----------
export async function me(wallet) {
  const { q } = await db();
  await refill(q, wallet);
  const [p] = await q("SELECT wallet, charges, energy, brushes FROM players WHERE wallet=$1", [wallet]);
  if (!p) return null;
  const rewards = await q("SELECT r.id, r.amount, r.reason, COALESCE(c.done,false) AS claimed FROM rewards r LEFT JOIN claims c ON c.id=r.claim_id WHERE r.wallet=$1 ORDER BY r.id DESC LIMIT 50", [wallet]);
  const [{ n }] = await q("SELECT COALESCE(sum(r.amount),0)::int AS n FROM rewards r LEFT JOIN claims c ON c.id=r.claim_id WHERE r.wallet=$1 AND NOT COALESCE(c.done,false)", [wallet]);
  const b = await balances(wallet).catch(() => ({ pol: null, ink: null, nfts: null }));
  return { ...p, brushes: p.brushes.split(",").filter(Boolean), rewards, unclaimed: n, ...b };
}
export async function latestMint() {
  const { q } = await db();
  return (await q("SELECT id, title, token_id, minted_tier, mint_tx, artist FROM art WHERE token_id IS NOT NULL ORDER BY token_id DESC LIMIT 10"));
}
