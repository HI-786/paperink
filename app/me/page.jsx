"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, useGame } from "@/lib/client/wallet";
import { ArtCard, Gate, num, short } from "@/lib/client/ui";
import { CHAIN, RULES } from "@/lib/config";
export default function Studio() {
  const { me, busy, claim, logout, run, say } = useGame();
  const [arts, setArts] = useState(null);
  const [theme, setTheme] = useState(null);
  useEffect(() => { if (me?.wallet) { api(`art?artist=${me.wallet}`).then(setArts).catch(() => {}); api("theme").then(setTheme).catch(() => {}); } }, [me?.wallet]);
  const vote = (i) => run("theme", async () => { setTheme(await api("theme", { choice: i })); say("Vote saved."); });
  return (
    <Gate why="Open your studio">
      {me && <>
        <div className="bar"><h1>My studio</h1><p className="on-mat">{short(me.wallet)}</p><button className="btn" onClick={logout}>Log out</button></div>
        <div className="studio">
          <section className="sheet pad">
            <h2>Rewards</h2>
            <p className="price">{me.unclaimed} INK</p>
            <button className="btn blue" disabled={busy || !me.unclaimed} onClick={claim}>{busy === "claim" ? "Claiming" : me.unclaimed ? "Claim rewards" : "Nothing to claim yet"}</button>
            <ul className="ledger">{me.rewards.map((r) => <li key={r.id}><span>{r.reason}</span><b>{r.claimed ? "Claimed" : `+${r.amount}`}</b></li>)}</ul>
          </section>
          <section className="sheet pad">
            <h2>Supplies</h2>
            <dl><dt>INK</dt><dd>{num(me.ink)}</dd><dt>{CHAIN.coin}</dt><dd>{num(me.pol, 4)}</dd><dt>Canvas charges</dt><dd>{me.charges}</dd><dt>Energy today</dt><dd>{me.energy} of {RULES.dailyEnergy}</dd><dt>Artwork NFTs held</dt><dd>{me.nfts ?? "?"}</dd></dl>
          </section>
          {theme && <section className="sheet pad">
            <h2>Vote on next week&apos;s theme</h2>
            <p className="small">Hold an artwork NFT or {RULES.themeMinInk} INK to vote.</p>
            <div className="stack">{theme.options.map((o) => <button key={o.i} className="ballot" disabled={busy} aria-pressed={theme.mine === o.i} onClick={() => vote(o.i)}><span>{o.name}</span><span>{o.votes}</span></button>)}</div>
          </section>}
        </div>
        <h2 className="on-mat-title">My drawings</h2>
        {arts?.length === 0 && <section className="sheet pad narrow"><p>You have not published anything yet.</p><Link className="btn blue" href="/">Start drawing</Link></section>}
        <div className="wall">{arts?.map((a) => <ArtCard key={a.id} a={a} />)}</div>
      </>}
    </Gate>
  );
}
