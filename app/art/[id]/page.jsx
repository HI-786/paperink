"use client";
import { use, useCallback, useEffect, useState } from "react";
import { api, useGame } from "@/lib/client/wallet";
import { Progress, num, short } from "@/lib/client/ui";
import { CHAIN_ID, DEPLOYMENT, RULES, SHOP, TIERS, addressLink, tierFor, txLink } from "@/lib/config";
export default function Art({ params }) {
  const { id } = use(params);
  const { me, busy, run, say, refresh, buyItem, mint, connect } = useGame();
  const [a, setA] = useState(null);
  const [bad, setBad] = useState("");
  const load = useCallback(() => api(`art/${id}`).then(setA).catch((e) => setBad(e.message)), [id]);
  useEffect(() => { load(); }, [load, me?.wallet]);
  if (bad) return <p className="sheet pad">{bad}</p>;
  if (!a) return <p className="sheet pad">Fetching the drawing.</p>;
  const mine = me?.wallet === a.artist;
  const tier = tierFor(a.likes);
  const like = () => run("like", async () => { await api(`art/${id}/like`, {}); await Promise.all([load(), refresh()]); say("Liked. You get INK if this drawing takes off."); });
  const buy = async (kind, done) => { if (await buyItem(kind, a.id, done)) load(); };
  return (
    <div className="art-page">
      <div className="paper"><img src={`/api/art/${a.id}/image`} alt={a.title} width="600" height="600" /></div>
      <section className="sheet pad">
        <h1>{a.title}</h1>
        <p className="small">By {addressLink(a.artist) ? <a href={addressLink(a.artist)} target="_blank" rel="noreferrer">{short(a.artist)}</a> : short(a.artist)}{mine && " (you)"}</p>
        <p className="likes"><b>{a.likes}</b> {a.likes === 1 ? "like" : "likes"}</p>
        <Progress likes={a.likes} />
        {!me && <button className="btn blue" onClick={connect}>Connect wallet to like</button>}
        {me && !mine && <div className="stack">
          <button className="btn blue" disabled={busy || a.myVote > 0 || me.energy < 1} onClick={like}>{a.myVote ? "You liked this" : "Like (1 energy)"}</button>
          <button className="btn" disabled={busy || a.myVote >= RULES.inkVoteWeight} onClick={() => buy("inkvote", "INK like added.")}>{a.myVote >= RULES.inkVoteWeight ? "INK like given" : `INK like, worth ${RULES.inkVoteWeight} (${SHOP.inkvote.price} INK)`}</button>
          <p className="small">Like early: the first few fans earn {RULES.curatorBonus} INK each time a drawing reaches a new tier.</p>
        </div>}
        {a.token_id ? <div className="minted"><h2>{TIERS[a.minted_tier].name}</h2>
          <dl><dt>Token ID</dt><dd>{a.token_id}</dd><dt>Contract</dt><dd>{addressLink(DEPLOYMENT.nft?.address) ? <a href={addressLink(DEPLOYMENT.nft.address)} target="_blank" rel="noreferrer">{short(DEPLOYMENT.nft.address)}</a> : short(DEPLOYMENT.nft?.address)}</dd></dl>
          {txLink(a.mint_tx) && <a href={txLink(a.mint_tx)} target="_blank" rel="noreferrer">View mint transaction</a>}
          {CHAIN_ID === 137 && <a href={`https://opensea.io/item/polygon/${DEPLOYMENT.nft.address}/${a.token_id}`} target="_blank" rel="noreferrer">View on OpenSea</a>}</div>
          : mine && tier >= 0 && <div className="minted"><h2>Ready to mint as {TIERS[tier].name}</h2>
            <p>Costs {TIERS[tier].fee} INK plus a small network fee. You have {num(me.ink, 0)} INK.{tier < 2 && ` The tier is permanent, so wait for more likes if you want ${TIERS[tier + 1].name}.`}</p>
            <button className="btn blue big" disabled={busy} onClick={async () => { const r = await mint(a.id); if (r) setA(r); }}>{busy === "mint" ? "Minting" : "Mint this drawing"}</button></div>}
        {me && <button className="btn" disabled={busy || a.boosted} onClick={() => buy("boost", "Featured for 24 hours.")}>{a.boosted ? "Featured in the gallery" : `Feature for 24 hours (${SHOP.boost.price} INK)`}</button>}
      </section>
    </div>
  );
}
