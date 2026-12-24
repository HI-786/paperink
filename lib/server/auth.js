// Wallet login: the player signs a one-time message. No password and no gas.
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getAddress, verifyMessage } from "ethers";
import { CHAIN_ID, RULES } from "../config";
import { db } from "./db";

export class UserError extends Error { constructor(m, status = 400) { super(m); this.status = status; } }
const COOKIE = "paperink_session";
const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET is missing. Run: npm run setup");
  return s;
};
const mac = (v) => crypto.createHmac("sha256", secret()).update(v).digest("hex");

export async function loginMessage(address, host) {
  let wallet;
  try { wallet = getAddress(address); } catch { throw new UserError("That wallet address is not valid."); }
  const nonce = crypto.randomBytes(16).toString("hex");
  const scheme = /^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https";
  const message = `${host} wants you to sign in with your Ethereum account:\n${wallet}\n\nLog in to PaperInk. This is free and moves no funds.\n\nURI: ${scheme}://${host}\nVersion: 1\nChain ID: ${CHAIN_ID}\nNonce: ${nonce}\nIssued At: ${new Date().toISOString()}`;
  const { q } = await db();
  await q("DELETE FROM nonces WHERE created_at < now() - interval '10 minutes'");
  await q("INSERT INTO nonces (nonce, wallet, message) VALUES ($1,$2,$3)", [nonce, wallet, message]);
  return { nonce, message };
}

export async function login(nonce, signature) {
  const { q, tx } = await db();
  // Deleting the nonce first means each message works only once.
  const [row] = await q("DELETE FROM nonces WHERE nonce=$1 AND created_at > now() - interval '10 minutes' RETURNING *", [String(nonce)]);
  let who;
  try { who = verifyMessage(row.message, signature); } catch {}
  if (!row || who !== row.wallet) throw new UserError("Login failed. Connect your wallet again.", 401);
  await tx(async (q) => {
    await q("INSERT INTO players (wallet, charges, energy) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [who, RULES.startCharges, RULES.dailyEnergy]);
    await q("INSERT INTO rewards (wallet, amount, reason, once_key) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING", [who, RULES.welcome, "Welcome gift", `welcome:${who}`]);
  });
  const value = `${who}.${Date.now() + 7 * 864e5}`;
  (await cookies()).set(COOKIE, `${value}.${mac(value)}`, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 7 * 86400 });
  return who;
}
export async function logout() { (await cookies()).delete(COOKIE); }

export async function currentWallet() {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [wallet, exp, sig] = raw.split(".");
  const good = Buffer.from(mac(`${wallet}.${exp}`));
  const got = Buffer.from(sig || "");
  if (good.length !== got.length || !crypto.timingSafeEqual(good, got) || Number(exp) < Date.now()) return null;
  return wallet;
}
export async function requireWallet() {
  const w = await currentWallet();
  if (!w) throw new UserError("Connect your wallet first.", 401);
  return w;
}
