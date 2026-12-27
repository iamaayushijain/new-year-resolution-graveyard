"use client";

import Link from "next/link";
import { colourFor } from "@/lib/format";
import { NoteBody } from "./NoteBody";
import { ShareButtons } from "./ShareButtons";
import { useWall } from "./WallProvider";

export function MyCards() {
  const { all, myVotes, vote, setOpenId } = useWall();
  if (all.length === 0) {
    return (
      <div className="empty">
        <p>You haven&apos;t put a goal up yet.</p>
        <Link href="/submit" className="btn">Add your goal</Link>
      </div>
    );
  }
  return (
    <div className="feed">
      {all.map((c) => (
        <article key={c.id} className={`card ${c.status === "dead" ? "card-grave" : colourFor(c.id)}`}>
          <NoteBody c={c} mine={myVotes[c.id]} onVote={(v) => vote(c.id, v)} onOpen={() => setOpenId(c.id)} />
          {c.status === "alive" && c.moderation !== "hidden" && (
            <div className="dialog-links" style={{ marginTop: 12 }}>
              <Link href={`/checkin/${c.id}?action=alive`} className="btn btn-small">Check in</Link>
              <Link href={`/checkin/${c.id}?action=dead`} className="btn btn-plain btn-small">Bury it</Link>
            </div>
          )}
          {c.moderation !== "hidden" && (
            <div className="dialog-links" style={{ marginTop: 12 }}>
              <ShareButtons c={c} />
            </div>
          )}
          {c.status === "dead" && <p className="grave-soft" style={{ margin: "10px 0 0" }}>Buried {c.death_date}</p>}
        </article>
      ))}
    </div>
  );
}
