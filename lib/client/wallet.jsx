"use client";
// Wallet connection, transactions and messages for every page.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { BrowserProvider, Contract, ContractFactory, Interface, Signature, parseEther, toQuantity } from "ethers";
import { CHAIN, CHAIN_ID, DEPLOYMENT, txLink } from "../config";
import Ink from "../abi/InkToken.json";
import Nft from "../abi/PaperInkNFT.json";
import Exchange from "../abi/InkExchange.json";

const Ctx = createContext(null);
export const useGame = () => useContext(Ctx);

export async function api(path, body) {
  const r = await fetch(`/api/${path}`, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error || "The server did not answer. Try again.");
  return j;
}

const CONTRACT_ERRORS = {
  AlreadyClaimed: "You already claimed these rewards.", BadSignature: "The game server's approval was not accepted. Check that the server uses the same signer key as the contracts.",
  DailyCapReached: "Today's rewards for all players are used up. Claim tomorrow.", AlreadyMinted: "This drawing is already minted.", Expired: "The approval ran out. Try again.",
  DailyLimit: "That is over today's selling limit.", NotEnoughPol: "The exchange does not have enough POL for this.", NotEnoughInk: "The exchange does not have enough INK for this.",
  PriceMoved: "The price changed. Check it and try again.", ERC20InsufficientBalance: "You do not have enough INK.", ERC20InsufficientAllowance: "The INK approval did not go through. Try again.", EnforcedPause: "The exchange is paused.",
};
const ifaces = [Ink, Nft, Exchange].map((a) => new Interface(a.abi));
const cause = (e) => e?.error || e?.info?.error || e; // the wallet's own error, without the library's wrapper
const cancelled = (e) => e?.code === "ACTION_REJECTED" || cause(e)?.code === 4001;
const waiting = (e) => cause(e)?.code === -32002;
export function explain(e) {
  if (cause(e)?.code === 4100) return "MetaMask has not allowed this account on this network. In MetaMask, disconnect localhost:3000 or this site, then click Connect wallet again.";
  if (waiting(e)) return "MetaMask already has a request open. Open MetaMask, finish or cancel it, then try again.";
  if (cancelled(e)) return "You cancelled this in your wallet.";
  if (e?.code === "INSUFFICIENT_FUNDS" || /insufficient funds/i.test(e?.message || "")) return `You need a little more ${CHAIN.coin} to pay the network fee.`;
  const data = e?.data || e?.info?.error?.data?.data || e?.info?.error?.data;
  if (typeof data === "string") for (const i of ifaces) { try { const x = i.parseError(data); if (x) return CONTRACT_ERRORS[x.name] || `The contract refused this (${x.name}).`; } catch {} }
  if (e?.code === "UNKNOWN_ERROR") return `MetaMask reported a problem: ${cause(e)?.data?.message || cause(e)?.message || "no details given"}${cause(e)?.code ? ` (code ${cause(e).code})` : ""}`;
  if (e?.shortMessage) return `The transaction did not go through: ${e.shortMessage}`;
  return e?.message || "That did not work. Try again.";
}

async function pickNetwork() {
  const eth = window.ethereum;
  const chainId = toQuantity(CHAIN_ID);
  if ((await eth.request({ method: "eth_chainId" })) === chainId) return;
  try { await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] }); }
  catch (e) {
    if (e.code !== 4902 && e?.data?.originalError?.code !== 4902) throw e;
    await eth.request({ method: "wallet_addEthereumChain", params: [{ chainId, chainName: CHAIN.name, nativeCurrency: { name: CHAIN.coin, symbol: CHAIN.coin, decimals: 18 }, rpcUrls: CHAIN.rpc, blockExplorerUrls: CHAIN.explorer ? [CHAIN.explorer] : undefined }] });
    await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
  }
}
// MetaMask 13.55 and newer can add a network without giving the account permission on it, then
// refuse every signature there with code 4100. Ask for the permission again, then retry once.
let healing = false;
const NEEDS_ACCOUNT = ["personal_sign", "eth_signTypedData_v4", "eth_sendTransaction"];
const signerOf = ({ method, params }) => (method === "personal_sign" ? params[1] : method === "eth_sendTransaction" ? params[0].from : params[0]).toLowerCase();
async function askWallet(req) {
  const eth = window.ethereum;
  try { return await eth.request(req); }
  catch (e) {
    if (e?.code !== 4100 || !NEEDS_ACCOUNT.includes(req.method)) throw e;
    healing = true;
    try {
      const again = async () => {
        await pickNetwork();
        const list = await eth.request({ method: "eth_accounts" });
        if (list[0]?.toLowerCase() !== signerOf(req)) throw new Error("Choose the same account in MetaMask, then try again.");
        return eth.request(req);
      };
      await eth.request({ method: "wallet_requestPermissions", params: [{ eth_accounts: {} }] });
      try { return await again(); }
      catch (e2) {
        if (e2?.code !== 4100) throw e2;
        await eth.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] });
        await eth.request({ method: "eth_requestAccounts" });
        return await again();
      }
    } finally { setTimeout(() => { healing = false; }, 1000); }
  }
}
export async function getSigner() {
  if (!window.ethereum) throw new Error("No wallet found. Install MetaMask, or open this page in the MetaMask app's browser.");
  await window.ethereum.request({ method: "eth_requestAccounts" });
  await pickNetwork();
  return new BrowserProvider({ request: askWallet }, undefined, { cacheTimeout: -1 }).getSigner();
}
export { ContractFactory, Ink, Nft, Exchange };

const PERMIT = { Permit: [["owner", "address"], ["spender", "address"], ["value", "uint256"], ["nonce", "uint256"], ["deadline", "uint256"]].map(([name, type]) => ({ name, type })) };
async function permit(s, ink, spender, value) {
  const deadline = Math.floor(Date.now() / 1000) + 3600;
  const raw = await s.signTypedData({ name: "PaperInk", version: "1", chainId: CHAIN_ID, verifyingContract: DEPLOYMENT.token.address }, PERMIT, { owner: s.address, spender, value, nonce: await ink.nonces(s.address), deadline });
  return { deadline, sig: Signature.from(raw) };
}

export function GameProvider({ children }) {
  const [me, setMe] = useState(null);
  const [ready, setReady] = useState(false);
  const [note, setNote] = useState(null);
  const [busy, setBusy] = useState(null);
  const timer = useRef();
  const lock = useRef(false);

  const say = useCallback((text, kind = "ok", hash) => {
    clearTimeout(timer.current);
    setNote({ text, kind, hash });
    if (kind !== "wait") timer.current = setTimeout(() => setNote(null), kind === "bad" ? 9000 : 7000);
  }, []);
  const refresh = useCallback(async () => { try { setMe(await api("me")); } catch {} setReady(true); }, []);

  useEffect(() => {
    (async () => { await refresh(); try { await api("sync", {}); await refresh(); } catch {} })();
    const eth = window.ethereum;
    if (!eth?.on) return;
    const changed = async (a) => {
      if (healing) return;
      const m = await api("me").catch(() => null);
      if (m && a[0]?.toLowerCase() !== m.wallet.toLowerCase()) { await api("auth/logout", {}).catch(() => {}); setMe(null); say("Your wallet account changed. Connect again.", "bad"); }
    };
    eth.on("accountsChanged", changed);
    return () => eth.removeListener?.("accountsChanged", changed);
  }, [refresh, say]);

  /** Runs one action at a time and turns failures into plain messages. */
  const run = useCallback(async (key, fn) => {
    if (lock.current) return;
    lock.current = true; setBusy(key);
    try { return await fn(); }
    catch (e) { console.warn(e); say(explain(e), "bad"); }
    finally { lock.current = false; setBusy(null); }
  }, [say]);

  const mySigner = async () => {
    const s = await getSigner();
    if (me && s.address !== me.wallet) throw new Error("Switch MetaMask back to the account you logged in with.");
    return s;
  };
  const send = async (promise, waiting) => {
    say("Approve this in your wallet.", "wait");
    const tx = await promise;
    say(waiting, "wait", tx.hash);
    const r = await tx.wait();
    return r.hash;
  };
  const inkC = (s) => new Contract(DEPLOYMENT.token.address, Ink.abi, s);

  const actions = {
    connect: () => run("connect", async () => {
      say("Approve the login in your wallet.", "wait");
      const signIn = async () => {
        const s = await getSigner();
        const { nonce, message } = await api("auth/message", { address: s.address });
        await api("auth/login", { nonce, signature: await s.signMessage(message) });
      };
      // MetaMask can fail once right after it adds a network, so give it a second chance.
      try { await signIn(); }
      catch (e) { if (e?.code !== "UNKNOWN_ERROR" || cancelled(e) || waiting(e) || cause(e)?.code === 4100) throw e; await new Promise((r) => setTimeout(r, 1500)); await signIn(); }
      await refresh();
      say("You are logged in.");
      return true;
    }),
    logout: () => run("logout", async () => { await api("auth/logout", {}); setMe(null); say("You are logged out."); }),
    buyItem: (kind, artId, done) => run(kind, async () => {
      const s = await mySigner();
      const o = await api("orders", { kind, artId });
      const hash = await send(inkC(s).spend(parseEther(String(o.price)), o.id), "Paying with INK. This takes a few seconds.");
      await api("sync", {}); await refresh();
      say(done, "ok", hash);
      return true;
    }),
    claim: () => run("claim", async () => {
      const s = await mySigner();
      const c = await api("claim", {});
      const hash = await send(inkC(s).claimReward(parseEther(String(c.amount)), c.id, c.signature), "Claiming your INK.");
      await api("sync", {}); await refresh();
      say(`${c.amount} INK claimed.`, "ok", hash);
      return true;
    }),
    mint: (id) => run("mint", async () => {
      const s = await mySigner();
      say("Preparing your artwork.", "wait");
      const v = await api(`art/${id}/mint`, {});
      if (Number(me.ink) * 1e18 < Number(v.fee)) throw new Error("You do not have enough INK for the minting fee. Claim rewards or visit the exchange.");
      say("Sign the INK approval in your wallet. This one is free.", "wait");
      const p = await permit(s, inkC(s), DEPLOYMENT.nft.address, v.fee);
      const nft = new Contract(DEPLOYMENT.nft.address, Nft.abi, s);
      const hash = await send(nft.mintWithPermit(v.artHash, v.tier, v.uri, v.deadline, v.signature, v.fee, p.deadline, p.sig.v, p.sig.r, p.sig.s), "Minting your artwork.");
      const a = await api(`art/${id}/minted`, { hash });
      await refresh();
      say(`Minted as token #${a.token_id}.`, "ok", hash);
      return a;
    }),
    swapBuy: (pol, minInk) => run("swap", async () => {
      const s = await mySigner();
      const ex = new Contract(DEPLOYMENT.exchange.address, Exchange.abi, s);
      const hash = await send(ex.buyInk(minInk, { value: pol }), "Swapping POL for INK.");
      await refresh(); say("Swap complete. Your INK has arrived.", "ok", hash);
      return hash;
    }),
    swapSell: (ink, minPol) => run("swap", async () => {
      const s = await mySigner();
      const ex = new Contract(DEPLOYMENT.exchange.address, Exchange.abi, s);
      say("Sign the INK approval in your wallet. This one is free.", "wait");
      const p = await permit(s, inkC(s), ex.target, ink);
      const hash = await send(ex.sellInkWithPermit(ink, minPol, p.deadline, p.sig.v, p.sig.r, p.sig.s), "Swapping INK for POL.");
      await refresh(); say("Swap complete. Your POL has arrived.", "ok", hash);
      return hash;
    }),
  };

  return (
    <Ctx.Provider value={{ me, ready, busy, say, run, refresh, send, ...actions }}>
      {children}
      <div className="note-area" role="status" aria-live="polite">
        {note && <div className={`note ${note.kind}`}><span>{note.text}</span>{txLink(note.hash) && <a href={txLink(note.hash)} target="_blank" rel="noreferrer">View transaction</a>}{note.kind !== "wait" && <button onClick={() => setNote(null)} aria-label="Dismiss">×</button>}</div>}
      </div>
    </Ctx.Provider>
  );
}
