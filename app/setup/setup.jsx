"use client";
import { useEffect, useState } from "react";
import { formatEther, parseEther } from "ethers";
import { ContractFactory, Exchange, Ink, Nft, api, getSigner, useGame } from "@/lib/client/wallet";
import { Contract } from "ethers";
import { CHAIN, CHAIN_ID, DEPLOYMENT, txLink } from "@/lib/config";
const STOCK = "200000";
const GAS = 5_500_000n; // all four transactions (measured at 4.9 million), rounded up
export default function Setup() {
  const { run, busy, send, say } = useGame();
  const [d, setD] = useState(DEPLOYMENT);
  const [server, setServer] = useState("");
  const [reserve, setReserve] = useState(CHAIN_ID === 80002 ? "0.01" : "1");
  const [cost, setCost] = useState(null);
  useEffect(() => { api("setup").then((r) => { setServer(r.signer); if (r.progress) setD(r.progress); }).catch((e) => say(e.message, "bad")); }, [say]);
  const amount = (() => { try { return parseEther(reserve); } catch { return null; } })();
  const check = () => run("check", async () => {
    const s = await getSigner();
    const [bal, price] = await Promise.all([s.provider.getBalance(s.address), s.provider.send("eth_gasPrice", [])]);
    setCost({ who: s.address, bal, gas: (GAS * BigInt(price) * 3n) / 2n }); // half extra, because prices move
  });
  const deploy = () => run("deploy", async () => {
    const s = await getSigner();
    if (d.owner && d.owner !== s.address) throw new Error(`Continue with the wallet that started: ${d.owner}`);
    let now = { ...d, owner: s.address, signer: d.signer || server };
    const save = async (patch) => { now = { ...now, ...patch }; setD(now); await api("setup", { deployment: now }); };
    const put = async (key, art, label, args, opts = {}) => {
      if (now[key]) return;
      const c = await new ContractFactory(art.abi, art.bytecode, s).deploy(...args, opts);
      say(`Deploying the ${label}.`, "wait", c.deploymentTransaction().hash);
      await c.waitForDeployment();
      await save({ [key]: { address: await c.getAddress(), tx: c.deploymentTransaction().hash, args } });
    };
    say("Approve each step in your wallet.", "wait");
    await put("token", Ink, "INK token", [now.signer]);
    await put("nft", Nft, "artwork NFT", [now.token.address, now.signer]);
    await put("exchange", Exchange, "exchange", [now.token.address], { value: amount });
    if (!now.stockTx) await save({ stockTx: await send(new Contract(now.token.address, Ink.abi, s).transfer(now.exchange.address, parseEther(STOCK)), "Stocking the exchange with INK.") });
    say("Deployed. Your game is connected.");
  });
  const steps = [["INK token", d.token?.tx], ["Artwork NFT", d.nft?.tx], ["Exchange, with its POL reserve", d.exchange?.tx], [`${Number(STOCK).toLocaleString("en")} INK moved into the exchange`, d.stockTx]];
  const wrong = d.signer && server && d.signer !== server;
  return (
    <section className="sheet pad proof">
      <h1>Deploy to {CHAIN.name}</h1>
      {CHAIN_ID === 137 && <p className="warn">This is the real network. You will spend real POL, and deployed contracts cannot be edited.</p>}
      {wrong && <p className="warn">These contracts expect the signer {d.signer}, but this computer uses {server}. Restore the original SERVER_SIGNER_KEY.</p>}
      <ol className="steps">{steps.map(([t, h]) => <li key={t} className={h ? "done" : ""}><span>{t}</span>{h ? (txLink(h) ? <a href={txLink(h)} target="_blank" rel="noreferrer">View transaction</a> : <span>Done</span>) : <span>Waiting</span>}</li>)}</ol>
      {!d.stockTx && <>
        {!d.exchange && <label>POL to put in the exchange reserve<input value={reserve} onChange={(e) => setReserve(e.target.value)} inputMode="decimal" /></label>}
        {cost && <p>Wallet {cost.who} holds {Number(formatEther(cost.bal)).toFixed(4)} POL. The fees should be at most about {Number(formatEther(cost.gas)).toFixed(4)} POL, plus the reserve.{amount != null && cost.bal < cost.gas + (d.exchange ? 0n : amount) && " That is not enough yet."}</p>}
        <div className="row"><button className="btn" disabled={busy} onClick={check}>Check wallet and cost</button><button className="btn blue" disabled={busy || !server || amount === null || wrong} onClick={deploy}>{d.token ? "Continue deployment" : "Deploy the contracts"}</button></div>
      </>}
      {d.stockTx && <p>All done. The addresses are saved in deployments.json, which is safe to upload to GitHub.</p>}
    </section>
  );
}
