"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useActionState, useEffect, useRef, useState } from "react";
import { buryAction, checkInAlive, saveNote, type BuryState, type CheckinResult } from "@/app/actions";
import { colourFor } from "@/lib/format";
import type { Checkin, Commitment } from "@/lib/types";
import { CHECKINS, nextCheckin, streakLine, timeUntil, weeksSurvived } from "@/lib/checkins";
import { Timeline } from "./Timeline";

export function CheckinFlow(props: { c: Commitment; checkins: Checkin[]; action: "alive" | "dead"; token: string | null }) {
  return props.action === "alive" ? <StillGoing {...props} /> : <Bury {...props} />;
}

// "Still going strong": one click from the email. The check-in is recorded
// here (in the browser, not on page load) so email link scanners can't do it.
function StillGoing({ c, token }: { c: Commitment; token: string | null }) {
  const [res, setRes] = useState<CheckinResult | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    checkInAlive(c.id, token).then(setRes).catch(() => setRes({ ok: false, error: "failed" }));
  }, [c.id, token]);

  if (!res) {
    return (
      <div className="bridge" aria-busy="true">
        <p style={{ margin: 0 }}>Checking you in…</p>
      </div>
    );
  }
  if (!res.ok && res.error === "not open") {
    const next = nextCheckin(c);
    return (
      <div className="bridge">
        <h1 className="hand page-h1" style={{ fontSize: "1.6rem" }}>Nothing to check in on yet</h1>
        <p>{next.kind === "waiting" ? `Your next check-in opens in ${timeUntil(next.opens)}.` : next.kind === "expired" ? "This goal has expired because too many check-ins were missed." : "All your check-ins are finished."}</p>
        <Link href="/me" className="btn btn-small">Your goals</Link>
      </div>
    );
  }
  if (!res.ok) {
    return (
      <div className="bridge" role="alert">
        <p>That didn&apos;t go through. Try the link again in a minute.</p>
      </div>
    );
  }

  const done = async () => {
    if (note.trim()) {
      setSaving(true);
      await saveNote(c.id, token, res.number, note);
      setSaving(false);
    }
    setSaved(true);
  };

  const card = res.commitment;
  return (
    <>
      <div className="bridge">
        <h1 className="hand page-h1" style={{ fontSize: "1.8rem" }}>Nice. Check-in {res.number} of {CHECKINS} done.</h1>
        <p style={{ margin: 0 }}>{streakLine(card)}{card.current_streak > 1 ? ` · ${card.current_streak} in a row` : ""}</p>
      </div>
      <motion.article
        className={`note-big ${colourFor(card.id)}`}
        initial={{ scale: 0.97 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 500, damping: 20 }}
      >
        <span className="pin" />
        <div className="note-goal hand">{card.commitment_text}</div>
        <Timeline c={card} checkins={res.checkins} />
        {saved ? (
          <p style={{ marginTop: 16 }}>
            Done. <Link href={`/c/${card.id}`}>See your card</Link>
          </p>
        ) : (
          <div className="form-stack" style={{ marginTop: 16, gap: 10 }}>
            <div className="field">
              <label htmlFor="note">How&apos;s it going? <span className="hint">(optional, shows on your card)</span></label>
              <input id="note" maxLength={140} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Up to 10k without stopping" />
            </div>
            <button type="button" className="btn" onClick={done} disabled={saving}>
              {saving ? "Saving…" : "Done"}
            </button>
          </div>
        )}
      </motion.article>
    </>
  );
}

// "I broke it": the owner writes the cause of death and buries the card.
function Bury({ c, checkins, token }: { c: Commitment; checkins: Checkin[]; token: string | null }) {
  const [state, action, pending] = useActionState<BuryState, FormData>(buryAction, null);
  const today = new Date().toISOString().slice(0, 10);

  // After burying, the page reloads its data, so the card may arrive already dead.
  const result = state?.ok ? state : c.status === "dead" ? { commitment: c, checkins } : null;
  if (result) {
    const dead = result.commitment;
    const weeks = weeksSurvived(dead);
    return (
      <>
        <motion.article
          className="note-big note-grave"
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.3 }}
        >
          <div className="note-name">{dead.nickname}</div>
          <div className="note-goal hand">{dead.commitment_text}</div>
          <div className="death">
            <div><span className="death-k">Died</span> {dead.death_date}</div>
            <div><span className="death-k">Cause of death</span> {dead.cause_of_death}</div>
            <div><span className="death-k">Believed in</span> {dead.believe_count} {dead.believe_count === 1 ? "person" : "people"}</div>
          </div>
          <Timeline c={dead} checkins={result.checkins} />
          <p className="rip">
            Rest in peace. {weeks === 0 ? "It didn't make it a week." : `You made it ${weeks} ${weeks === 1 ? "week" : "weeks"}. That's more than most.`}
          </p>
        </motion.article>
        <p style={{ marginTop: 20, display: "flex", gap: 20, flexWrap: "wrap" }}>
          <Link href="/graveyard" className="on-cork">See it in the graveyard</Link>
          <Link href="/submit" className="on-cork">Start a new goal</Link>
        </p>
      </>
    );
  }

  return (
    <article className="note-big note-grave">
      <h1 className="hand page-h1" style={{ fontSize: "1.8rem" }}>Send it to the graveyard</h1>
      <p style={{ margin: "0 0 4px" }}>
        <strong>{c.commitment_text}</strong>
      </p>
      <p className="grave-soft" style={{ margin: "0 0 18px" }}>
        It leaves the wall and goes to the graveyard, with everything on it. Everyone who voted can see it. This can&apos;t be undone.
      </p>
      <form action={action} className="form-stack">
        <input type="hidden" name="id" value={c.id} />
        <input type="hidden" name="t" value={token ?? ""} />
        <div className="field">
          <label htmlFor="cause">Cause of death</label>
          <input id="cause" name="cause_of_death" maxLength={140} required placeholder="It rained once and I never went back" autoFocus />
        </div>
        <div className="field">
          <label htmlFor="ddate">When did it die?</label>
          <input id="ddate" name="death_date" type="date" defaultValue={today} min={c.created_at.slice(0, 10)} max={today} required />
        </div>
        {state && !state.ok && <p className="field-error field-error-dark" role="alert">{state.error}</p>}
        <button className="btn" disabled={pending}>{pending ? "Burying…" : "Bury it"}</button>
        <Link href={`/checkin/${c.id}?action=alive${token ? `&t=${encodeURIComponent(token)}` : ""}`} className="grave-soft">
          Actually, it&apos;s still alive
        </Link>
      </form>
    </article>
  );
}
