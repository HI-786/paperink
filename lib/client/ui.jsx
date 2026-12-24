"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CHAIN, TIERS, tierFor } from "../config";
import { useGame } from "./wallet";

export const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");
export const num = (v, d = 2) => (v == null ? "?" : Number(v).toLocaleString("en", { maximumFractionDigits: d }));
const TABS = [["/", "Draw"], ["/gallery", "Gallery"], ["/shop", "Shop"], ["/exchange", "Exchange"], ["/me", "My studio"], ["/proof", "On-chain proof"]];

export function Header() {
  const path = usePathname();
  const { me, ready, busy, connect } = useGame();
  return (
    <header className="top">
      <Link href="/" className="logo">PaperInk</Link>
      <nav aria-label="Main">{TABS.map(([h, t]) => <Link key={h} href={h} aria-current={path === h ? "page" : undefined}>{t}</Link>)}</nav>
      <div className="wallet">
        {me ? <Link href="/me" className="purse"><b>{num(me.ink, 0)} INK</b><span>{short(me.wallet)}</span></Link>
          : <button className="btn yellow" disabled={!ready || busy === "connect"} onClick={connect}>{busy === "connect" ? "Check your wallet" : "Connect wallet"}</button>}
      </div>
    </header>
  );
}
export function Gate({ children, why }) {
  const { me, ready, connect, busy } = useGame();
  if (!ready) return <section className="sheet pad"><p>Loading your studio.</p></section>;
  if (me) return children;
  return <section className="sheet pad narrow"><h1>{why}</h1><p>Connect a wallet such as MetaMask. Logging in is a free signature and moves no funds.</p><button className="btn blue" disabled={busy === "connect"} onClick={connect}>Connect wallet</button></section>;
}
export function Progress({ likes }) {
  const next = TIERS.find((t) => likes < t.likes);
  if (!next) return <p className="small">Top tier reached.</p>;
  return <div className="progress"><progress value={likes} max={next.likes} aria-label={`Likes towards ${next.name}`} /><span className="small">{next.likes - likes} more for {next.name}</span></div>;
}
export function ArtCard({ a }) {
  const t = a.minted_tier ?? tierFor(a.likes);
  return (
    <Link href={`/art/${a.id}`} className={`art-card tier${t}`}>
      {t >= 0 && <span className="tape">{TIERS[t].name}</span>}
      <img src={`/api/art/${a.id}/image`} alt={a.title} loading="lazy" width="600" height="600" />
      <span className="art-title">{a.title}</span>
      <span className="art-meta"><span>{a.likes} {a.likes === 1 ? "like" : "likes"}</span><span>{a.boosted ? "Featured" : a.token_id ? `Token #${a.token_id}` : short(a.artist)}</span></span>
    </Link>
  );
}
export const NetworkNote = () => <span>Runs on {CHAIN.name}</span>;
