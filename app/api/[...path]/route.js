import fs from "node:fs";
import { UserError, currentWallet, login, loginMessage, logout, requireWallet } from "@/lib/server/auth";
import * as game from "@/lib/server/game";
import { exchangeState, signer } from "@/lib/server/chain";
import { CHAIN_ID } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const progressFile = `.deploy-progress-${CHAIN_ID}.json`;
const localOnly = (req) => {
  if (process.env.NODE_ENV === "production" || !/^(localhost|127\.0\.0\.1)(:|$)/.test(req.headers.get("host") || "")) throw new UserError("Not found.", 404);
};
const origin = (req) => process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || new URL(req.url).origin;

const GET = {
  me: async () => { const w = await currentWallet(); return w ? game.me(w) : null; },
  art: async (req) => { const s = new URL(req.url).searchParams; return game.gallery(s.get("sort"), s.get("artist")); },
  "art/*": async (req, id) => game.artwork(id, await currentWallet()),
  "art/*/image": async (req, id) => new Response(await game.image(id), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=31536000, immutable" } }),
  "art/*/metadata": async (req, id) => game.metadata(id, new URL(req.url).searchParams.get("tier"), origin(req)),
  exchange: async () => exchangeState(await currentWallet()),
  theme: async () => game.theme(await currentWallet()),
  mints: () => game.latestMint(),
  setup: async (req) => { localOnly(req); return { signer: signer().address, progress: fs.existsSync(progressFile) ? JSON.parse(fs.readFileSync(progressFile, "utf8")) : null }; },
};
const POST = {
  "auth/message": (req, b) => loginMessage(b.address, req.headers.get("host")),
  "auth/login": async (req, b) => ({ wallet: await login(b.nonce, b.signature) }),
  "auth/logout": async () => { await logout(); return {}; },
  art: async (req, b) => game.publish(await requireWallet(), b.title, b.image),
  "art/*/like": async (req, b, id) => game.like(await requireWallet(), id),
  "art/*/mint": async (req, b, id) => game.prepareMint(await requireWallet(), id, origin(req)),
  "art/*/minted": async (req, b, id) => game.recordMint(await requireWallet(), id, b.hash),
  orders: async (req, b) => game.createOrder(await requireWallet(), String(b.kind), b.artId),
  sync: async () => { await game.sync(await requireWallet()); return {}; },
  claim: async () => game.claim(await requireWallet()),
  theme: async (req, b) => game.voteTheme(await requireWallet(), b.choice),
  setup: async (req, b) => {
    localOnly(req);
    // Unfinished work goes in its own file: changing deployments.json reloads the website.
    if (!b.deployment?.stockTx) { fs.writeFileSync(progressFile, JSON.stringify(b.deployment, null, 2)); return {}; }
    const all = JSON.parse(fs.readFileSync("deployments.json", "utf8"));
    all[CHAIN_ID] = b.deployment;
    fs.writeFileSync("deployments.json", JSON.stringify(all, null, 2) + "\n");
    fs.rmSync(progressFile, { force: true });
    return {};
  },
};

async function handle(table, req, ctx) {
  try {
    const { path } = await ctx.params;
    const wild = path.length > 1 && path[0] === "art";
    const fn = table[wild ? ["art", "*", ...path.slice(2)].join("/") : path.join("/")];
    if (!fn) throw new UserError("Not found.", 404);
    let body = {};
    if (req.method === "POST") {
      if (!req.headers.get("content-type")?.startsWith("application/json")) throw new UserError("Send JSON.", 415);
      body = await req.json().catch(() => null);
      if (!body || typeof body !== "object") throw new UserError("Send JSON.");
      return Response.json(await fn(req, body, path[1]));
    }
    const out = await fn(req, path[1]);
    return out instanceof Response ? out : Response.json(out);
  } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: "Something broke on the server. Try again." }, { status: 500 });
  }
}
const get = (req, ctx) => handle(GET, req, ctx);
const post = (req, ctx) => handle(POST, req, ctx);
export { get as GET, post as POST };
