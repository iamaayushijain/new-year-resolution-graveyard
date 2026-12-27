"use client";

import type { Checkin, Commitment } from "@/lib/types";
import { timeline } from "@/lib/checkins";

const LABEL = { done: "checked in", missed: "missed", open: "open now", upcoming: "still to come", died: "died" } as const;

// One mark for each of the 7 check-ins.
export function Timeline({ c, checkins }: { c: Commitment; checkins: Checkin[] | null }) {
  if (!checkins) return <div className="timeline skel-line" aria-hidden />;
  const dots = timeline(c, checkins);
  const notes = checkins.filter((k) => k.note).sort((a, b) => b.week_number - a.week_number);
  return (
    <div className="timeline-wrap">
      <div className="timeline-label">Check-ins</div>
      <ol className="timeline" aria-label="Check-ins">
        {dots.map((d) => (
          <li key={d.n} className={`dot dot-${d.kind}`} title={`Check-in ${d.n}: ${LABEL[d.kind]}`}>
            <span className="visually-hidden">{`Check-in ${d.n}: ${LABEL[d.kind]}`}</span>
          </li>
        ))}
      </ol>
      {notes.length > 0 && (
        <ul className="notes-log">
          {notes.map((k) => (
            <li key={k.week_number}>
              <span className="notes-week">Check-in {k.week_number}</span> {k.note}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
