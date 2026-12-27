"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { colourFor } from "@/lib/format";
import { NoteBody } from "./NoteBody";
import { useWall } from "./WallProvider";

const PAGE = 24;

// The same cards as the board, as a list. Renders in pages of 24 as you
// reach the bottom, so hundreds of cards stay quick.
export function Feed() {
  const { board: feed, myVotes, vote, setOpenId, all, sort, scope, name } = useWall();
  const [shown, setShown] = useState(PAGE);
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => setShown(PAGE), [feed]);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => e.isIntersecting && setShown((n) => Math.min(n + PAGE, feed.length)),
      { rootMargin: "800px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [feed.length]);

  if (scope === "friends" && feed.length === 0) return null; // the board above says what to do
  if (scope !== "friends" && !all.some((c) => c.status === "alive")) {
    return (
      <div className="empty">
        <h3 className="hand">Be the first to put your 2027 on the wall</h3>
        <Link href="/submit" className="btn">Add your goal</Link>
      </div>
    );
  }
  if (feed.length === 0) {
    const msg =
      name.trim()
        ? `No goals here from anyone called "${name.trim()}".`
        : sort === "underdogs"
          ? "No underdogs yet: mostly doubted, but still checking in."
          : sort === "dying"
            ? "Nobody has missed a check-in. Yet."
            : "No goals match these filters.";
    return (
      <div className="empty">
        <p style={{ margin: 0 }}>{msg}</p>
      </div>
    );
  }

  return (
    <>
      <div className="feed">
        {feed.slice(0, shown).map((c) => (
          <article key={c.id} className={`card ${c.status === "dead" ? "card-grave" : colourFor(c.id)}`}>
            <NoteBody c={c} mine={myVotes[c.id]} onVote={(v) => vote(c.id, v)} onOpen={() => setOpenId(c.id)} />
          </article>
        ))}
      </div>
      {shown < feed.length && <div ref={sentinel} className="feed-more" />}
      <p className="feed-count">
        Showing {Math.min(shown, feed.length)} of {feed.length}
      </p>
    </>
  );
}
