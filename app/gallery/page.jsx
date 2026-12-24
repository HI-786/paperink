"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, useGame } from "@/lib/client/wallet";
import { ArtCard } from "@/lib/client/ui";
import { RULES } from "@/lib/config";
export default function Gallery() {
  const { me } = useGame();
  const [sort, setSort] = useState("top");
  const [list, setList] = useState(null);
  const [bad, setBad] = useState("");
  useEffect(() => { setBad(""); api(`art?sort=${sort}`).then(setList).catch((e) => setBad(e.message)); }, [sort]);
  return (
    <>
      <div className="bar"><h1>Gallery</h1>
        <div className="switch" role="group" aria-label="Sort"><button aria-pressed={sort === "top"} onClick={() => setSort("top")}>Most liked</button><button aria-pressed={sort === "new"} onClick={() => setSort("new")}>Newest</button></div>
        {me && <p className="on-mat">{me.energy} of {RULES.dailyEnergy} likes left today</p>}
      </div>
      {bad && <p className="sheet pad">{bad}</p>}
      {list?.length === 0 && <section className="sheet pad narrow"><h2>The wall is empty</h2><p>Publish the first drawing and it will hang here.</p><Link className="btn blue" href="/">Start drawing</Link></section>}
      <div className="wall">{list?.map((a) => <ArtCard key={a.id} a={a} />)}</div>
    </>
  );
}
