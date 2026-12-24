"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client/wallet";
import { CHAIN, CHAIN_ID, DEPLOYMENT as D, TIERS, addressLink, isDeployed, txLink } from "@/lib/config";
const Ext = ({ href, children }) => (href ? <a className="hash" href={href} target="_blank" rel="noreferrer">{children}</a> : <span className="hash">{children}</span>);
export default function Proof() {
  const [mints, setMints] = useState([]);
  const [site, setSite] = useState("");
  useEffect(() => { setSite(location.origin); api("mints").then(setMints).catch(() => {}); }, []);
  if (!isDeployed) return <section className="sheet pad narrow"><h1>On-chain proof</h1><p>The contracts are not on {CHAIN.name} yet. Deploy them and this page fills itself in.</p></section>;
  const last = mints.find((m) => m.mint_tx) || mints[0];
  return (
    <section className="sheet pad proof">
      <h1>On-chain proof</h1>
      <p>Everything here can be checked on the public blockchain.</p>
      <dl>
        <dt>Live game</dt><dd>{site}</dd>
        <dt>Network</dt><dd>{CHAIN.name} (chain {CHAIN_ID})</dd>
        <dt>Token</dt><dd>PaperInk (INK)</dd>
        <dt>Token contract</dt><dd><Ext href={addressLink(D.token.address)}>{D.token.address}</Ext></dd>
        <dt>Token deployment</dt><dd><Ext href={txLink(D.token.tx)}>{D.token.tx}</Ext></dd>
        <dt>NFT contract</dt><dd><Ext href={addressLink(D.nft.address)}>{D.nft.address}</Ext></dd>
        <dt>NFT deployment</dt><dd><Ext href={txLink(D.nft.tx)}>{D.nft.tx}</Ext></dd>
        <dt>Exchange contract</dt><dd><Ext href={addressLink(D.exchange.address)}>{D.exchange.address}</Ext></dd>
        <dt>Exchange deployment</dt><dd><Ext href={txLink(D.exchange.tx)}>{D.exchange.tx}</Ext></dd>
        <dt>INK transfer</dt><dd><Ext href={txLink(D.stockTx)}>{D.stockTx}</Ext></dd>
        <dt>Public wallet</dt><dd><Ext href={addressLink(D.owner)}>{D.owner}</Ext></dd>
        <dt>Latest NFT</dt><dd>{last ? `Token ${last.token_id}, "${last.title}" (${TIERS[last.minted_tier].name})` : "None minted yet"}</dd>
        {last?.mint_tx && <><dt>Mint transaction</dt><dd><Ext href={txLink(last.mint_tx)}>{last.mint_tx}</Ext></dd></>}
      </dl>
    </section>
  );
}
