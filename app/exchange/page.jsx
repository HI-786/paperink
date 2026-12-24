"use client";
import { useCallback, useEffect, useState } from "react";
import { formatEther, parseEther } from "ethers";
import { api, useGame } from "@/lib/client/wallet";
import { num } from "@/lib/client/ui";
import { CHAIN, DEPLOYMENT, addressLink, txLink } from "@/lib/config";
const parse = (v) => { try { const n = parseEther(v); return n > 0n ? n : null; } catch { return null; } };
export default function ExchangePage() {
  const { me, busy, connect, swapBuy, swapSell } = useGame();
  const [side, setSide] = useState("buy");
  const [amount, setAmount] = useState("");
  const [x, setX] = useState(null);
  const [bad, setBad] = useState("");
  const [last, setLast] = useState(null);
  const load = useCallback(() => api("exchange").then((d) => { setX(d); setBad(""); }).catch((e) => setBad(e.message)), []);
  useEffect(() => { load(); }, [load, me?.wallet]);
  const buy = side === "buy";
  const inn = parse(amount);
  let out = 0n;
  if (x && inn) { if (buy) out = inn * BigInt(x.rate); else { const g = inn / BigInt(x.rate); out = g - (g * BigInt(x.feeBps)) / 10000n; } }
  let stop = "";
  if (amount && !inn) stop = "Enter an amount above zero.";
  else if (x?.paused) stop = "The exchange is paused.";
  else if (inn && x && me) {
    if (buy && me.pol != null && inn >= parseEther(me.pol)) stop = `You need more ${CHAIN.coin} to cover this and the network fee.`;
    else if (!buy && me.ink != null && inn > parseEther(me.ink)) stop = "You do not have that much INK.";
    else if (!buy && inn > parseEther(x.sellLeft)) stop = `You can sell up to ${num(x.sellLeft)} INK today.`;
    else if (out > parseEther(buy ? x.stockInk : x.reservePol)) stop = `The exchange only holds ${buy ? num(x.stockInk) + " INK" : num(x.reservePol, 4) + " " + CHAIN.coin}.`;
  }
  const [from, to] = buy ? [CHAIN.coin, "INK"] : ["INK", CHAIN.coin];
  const swap = async () => { const h = await (buy ? swapBuy(inn, out) : swapSell(inn, out)); if (h) { setLast(h); setAmount(""); load(); } };
  return (
    <div className="exchange">
      <section className="sheet pad">
        <h1>Exchange</h1>
        <div className="switch" role="group" aria-label="Direction"><button aria-pressed={buy} onClick={() => { setSide("buy"); setAmount(""); }}>Buy INK</button><button aria-pressed={!buy} onClick={() => { setSide("sell"); setAmount(""); }}>Sell INK</button></div>
        <label className="money">You pay<span><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(",", "."))} placeholder="0" />{from}</span></label>
        {me && <p className="small">You have {num(buy ? me.pol : me.ink, 4)} {from}</p>}
        <div className="money">You get<span><output>{out ? num(formatEther(out), 6) : "0"}</output>{to}</span></div>
        <p className="stop" role="alert">{stop || bad}</p>
        {me ? <button className="btn blue big" disabled={!inn || !out || Boolean(stop) || busy || !x} onClick={swap}>{busy === "swap" ? "Swapping" : `Swap ${from} for ${to}`}</button>
          : <button className="btn blue big" onClick={connect}>Connect wallet to swap</button>}
        {txLink(last) && <p><a href={txLink(last)} target="_blank" rel="noreferrer">View your last swap</a></p>}
      </section>
      <section className="sheet pad rate">
        <p className="price">1 {CHAIN.coin}<br />= {x ? x.rate : "…"} INK</p>
        <dl>
          <dt>Selling fee</dt><dd>{x ? x.feeBps / 100 : "…"}%</dd>
          <dt>You can sell today</dt><dd>{num(x?.sellLeft)} INK</dd>
          <dt>{CHAIN.coin} in the exchange</dt><dd>{num(x?.reservePol, 4)}</dd>
          <dt>INK in the exchange</dt><dd>{num(x?.stockInk, 0)}</dd>
        </dl>
        <p className="small">The rate is fixed by the exchange contract. The daily limit stops free game rewards from emptying it.</p>
        {addressLink(DEPLOYMENT.exchange?.address) && <a href={addressLink(DEPLOYMENT.exchange.address)} target="_blank" rel="noreferrer">See the contract</a>}
      </section>
    </div>
  );
}
