"use client";

import Link from "next/link";
import { CalendarClock, Check } from "lucide-react";
import { format } from "date-fns";
import { useEffect, useState } from "react";
import { checkInAlive, saveNote } from "@/app/actions";
import { CHECKINS, MAX_MISSES, missedCheckins, nextCheckin, timeUntil } from "@/lib/checkins";
import type { Commitment } from "@/lib/types";
import { useWall } from "./WallProvider";

// Ticks every minute, so the countdown stays right and the button turns up on time.
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

// Check in right on your card, or see how long until the next one.
export function CheckInHere({ c }: { c: Commitment }) {
  const { upsert } = useWall();
  const now = useNow();
  const [justDone, setJustDone] = useState<number | null>(null); // offer a note for this one
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const next = nextCheckin(c, now);

  const checkIn = async () => {
    setBusy(true);
    setError(null);
    const res = await checkInAlive(c.id, null).catch(() => ({ ok: false as const, error: "failed" }));
    setBusy(false);
    if (!res.ok) {
      return setError(res.error === "forbidden" ? "You've been signed out. Sign in and try again." : "That didn't go through. Try again.");
    }
    upsert(res.commitment);
    setJustDone(res.number);
  };

  const addNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return setJustDone(null);
    setBusy(true);
    setError(null);
    const res = await saveNote(c.id, null, justDone!, note).catch(() => ({ ok: false as const }));
    setBusy(false);
    if (!res.ok) return setError("Your note didn't save. Try again.");
    setNote("");
    setJustDone(null);
  };

  return (
    <div className="check-in">
      {justDone !== null && (
        <>
          <p className="check-in-line" role="status"><Check size={18} aria-hidden /> Nice. Check-in {justDone} of {CHECKINS} done.</p>
          <form onSubmit={addNote} className="field">
            <label htmlFor={`note-${c.id}`}>How&apos;s it going? <span className="hint">(optional, shows on your card)</span></label>
            <input
              id={`note-${c.id}`}
              maxLength={140}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Up to 10k without stopping"
            />
            <button className="btn btn-small" disabled={busy}>{busy ? "Saving…" : note.trim() ? "Save note" : "Done"}</button>
          </form>
        </>
      )}
      {justDone === null && (
        // The server and the browser can be a moment (or a time zone) apart.
        <p className="check-in-line" suppressHydrationWarning>
          <CalendarClock size={18} aria-hidden />
          <span suppressHydrationWarning>
            {next.kind === "open" && `Check-in ${next.n} of ${CHECKINS} is open. ${timeUntil(next.until, now)} left.${missedCheckins(c, now) === MAX_MISSES ? " Miss it and your goal expires." : ""}`}
            {next.kind === "waiting" && `Next check-in in ${timeUntil(next.opens, now)} (${format(next.opens, "d MMM yyyy")})`}
            {next.kind === "expired" && `This goal has expired: more than ${MAX_MISSES} check-ins were missed.`}
            {next.kind === "finished" && "All check-ins finished. Now it's down to the deadline."}
          </span>
        </p>
      )}
      {error && <p className="field-error" role="alert">{error}</p>}
      {justDone === null && (
        <div className="dialog-links" style={{ marginTop: 0 }}>
          {next.kind === "open" && (
            <button type="button" className="btn btn-small" onClick={checkIn} disabled={busy}>
              {busy ? "Checking in…" : "Check in"}
            </button>
          )}
          <Link href={`/checkin/${c.id}?action=dead`} className="btn btn-plain btn-small">Bury it</Link>
        </div>
      )}
    </div>
  );
}
