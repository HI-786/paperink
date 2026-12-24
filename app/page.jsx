"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, useGame } from "@/lib/client/wallet";
import { BRUSHES, COLOURS, drawStroke } from "@/lib/client/brushes";
import { RULES, TIERS } from "@/lib/config";

const N = RULES.canvas;
export default function Draw() {
  const { me, busy, connect, run, refresh, say } = useGame();
  const router = useRouter();
  const canvas = useRef(), base = useRef(), live = useRef(null);
  const [strokes, setStrokes] = useState([]);
  const [brush, setBrush] = useState("marker");
  const [colour, setColour] = useState(COLOURS[0]);
  const [size, setSize] = useState(8);
  const [title, setTitle] = useState("");
  const [theme, setTheme] = useState(null);
  const touched = useRef(false); // save only after the player draws, so loading never wipes a draft

  useEffect(() => {
    api("theme").then(setTheme).catch(() => {});
    try { const d = JSON.parse(localStorage.getItem("paperink-draft")); if (Array.isArray(d)) setStrokes(d); } catch {}
  }, []);
  useEffect(() => {
    base.current ||= Object.assign(document.createElement("canvas"), { width: N, height: N });
    const c = base.current.getContext("2d");
    c.fillStyle = "#fff"; c.fillRect(0, 0, N, N);
    strokes.forEach((s) => drawStroke(c, s));
    paint();
    if (touched.current) try { localStorage.setItem("paperink-draft", JSON.stringify(strokes)); } catch {}
  }, [strokes]);

  function paint() {
    const c = canvas.current.getContext("2d");
    c.drawImage(base.current, 0, 0);
    if (live.current) drawStroke(c, live.current);
  }
  const at = (e) => { const r = canvas.current.getBoundingClientRect(); return [Math.round(((e.clientX - r.left) / r.width) * N * 10) / 10, Math.round(((e.clientY - r.top) / r.height) * N * 10) / 10]; };
  function down(e) {
    if (e.button || live.current) return;
    canvas.current.setPointerCapture(e.pointerId);
    live.current = { brush, colour, size, pts: [at(e)] }; paint();
  }
  function move(e) {
    if (!live.current) return;
    for (const p of e.nativeEvent.getCoalescedEvents?.() || [e]) live.current.pts.push(at(p));
    paint();
  }
  function up() { if (!live.current) return; const s = live.current; live.current = null; touched.current = true; setStrokes((l) => [...l, s]); }

  const owned = (b) => !b.premium || me?.brushes.includes(b.id);
  const publish = () => run("publish", async () => {
    const { id } = await api("art", { title, image: canvas.current.toDataURL("image/png") });
    touched.current = true; setStrokes([]); setTitle(""); try { localStorage.removeItem("paperink-draft"); } catch {} await refresh();
    say("Published to the gallery."); router.push(`/art/${id}`);
  });

  return (
    <>
      <h1 className="desk-title">Draw something worth liking.</h1>
      <div className="desk">
        <section className="tools sheet" aria-label="Drawing tools">
          <div className="brushes" role="group" aria-label="Brush">
            {BRUSHES.map((b) => owned(b)
              ? <button key={b.id} aria-pressed={brush === b.id} onClick={() => setBrush(b.id)}>{b.name}</button>
              : <Link key={b.id} href="/shop" className="locked">{b.name}<small>In the shop</small></Link>)}
          </div>
          <div className="colours" role="group" aria-label="Colour">
            {COLOURS.map((c) => <button key={c} style={{ background: c }} aria-label={`Colour ${c}`} aria-pressed={colour === c} onClick={() => { setColour(c); if (brush === "eraser") setBrush("marker"); }} />)}
            <label className="mix" style={{ background: colour }}><span>Mix</span><input type="color" value={colour} onChange={(e) => setColour(e.target.value)} aria-label="Mix your own colour" /></label>
          </div>
          <label className="size">Size <input type="range" min="2" max="48" value={size} onChange={(e) => setSize(+e.target.value)} /></label>
          <div className="row"><button className="btn" disabled={!strokes.length} onClick={() => { touched.current = true; setStrokes((l) => l.slice(0, -1)); }}>Undo</button><button className="btn" disabled={!strokes.length} onClick={() => { touched.current = true; setStrokes([]); }}>Clear</button></div>
        </section>
        <div className="paper"><canvas ref={canvas} width={N} height={N} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Drawing canvas" /></div>
        <section className="sheet pad publish">
          {theme && <p className="theme">This week&apos;s theme<strong>{theme.current}</strong></p>}
          <label>Title<input value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} placeholder="Name your drawing" /></label>
          {me ? <button className="btn blue big" disabled={!strokes.some((s) => s.brush !== "eraser") || !title.trim() || busy || me.charges < 1} onClick={publish}>{busy === "publish" ? "Publishing" : "Publish drawing"}</button>
            : <button className="btn blue big" disabled={busy === "connect"} onClick={connect}>Connect wallet to publish</button>}
          <p className="small">{me ? `Uses 1 of your ${me.charges} canvas charges.` : `New players get ${RULES.startCharges} free canvas charges.`}</p>
          <p className="small">Get {TIERS[0].likes} {TIERS[0].likes === 1 ? "like" : "likes"} and you can mint it as an NFT.</p>
        </section>
      </div>
    </>
  );
}
