"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { useGame } from "@/lib/client/wallet";
import { Gate, num } from "@/lib/client/ui";
import { drawStroke } from "@/lib/client/brushes";
import { SHOP } from "@/lib/config";
function Swatch({ brush }) {
  const ref = useRef();
  useEffect(() => {
    const c = ref.current.getContext("2d");
    c.clearRect(0, 0, 320, 110);
    const wave = (y, k) => Array.from({ length: 40 }, (_, i) => [24 + i * 7, y + Math.sin(i / 4 + k) * 20]);
    const [x, y] = brush === "water" ? ["#1fa4d8", "#f27fb2"] : ["#d8343f", "#2743e3"];
    drawStroke(c, { brush, colour: x, size: brush === "water" ? 26 : 9, pts: wave(42, 0) });
    drawStroke(c, { brush, colour: y, size: brush === "water" ? 26 : 9, pts: wave(68, 2) });
  }, [brush]);
  return <canvas ref={ref} width="320" height="110" aria-hidden="true" />;
}
export default function Shop() {
  const { me, busy, buyItem } = useGame();
  const Item = ({ id, art, owned, done }) => (
    <section className="item"><div className="pic">{art}</div><div><h2>{SHOP[id].name}</h2><p>{SHOP[id].text}</p></div>
      <button className="btn blue" disabled={busy || owned} onClick={() => buyItem(id, null, done)}>{owned ? "Owned" : busy === id ? "Buying" : `Buy for ${SHOP[id].price} INK`}</button></section>
  );
  return (
    <Gate why="Spend INK on your art">
      <div className="bar"><h1>Shop</h1><p className="on-mat">You have {num(me?.ink)} INK and {me?.charges} canvas charges</p></div>
      <div className="sheet shelf">
        <Item id="charges" done="5 canvas charges added." art={<span className="pile" aria-hidden="true"><i /><i /><i /><i /><i /></span>} />
        <Item id="neon" done="Neon brush unlocked." owned={me?.brushes.includes("neon")} art={<Swatch brush="neon" />} />
        <Item id="water" done="Watercolour brush unlocked." owned={me?.brushes.includes("water")} art={<Swatch brush="water" />} />
        <p className="pad small">INK spent here is burned, which means it is removed for good. To feature a drawing or give an INK like, open it in the <Link href="/gallery">gallery</Link>. Short on INK? Visit the <Link href="/exchange">exchange</Link>.</p>
      </div>
    </Gate>
  );
}
