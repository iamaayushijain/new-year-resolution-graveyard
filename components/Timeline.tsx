"use client";

import type { Checkin, Commitment } from "@/lib/types";
import { timeline } from "@/lib/weeks";

const LABEL = { done: "checked in", missed: "missed", pending: "this week, not checked in yet", died: "died" } as const;

// One mark per week since the card went up.
export function Timeline({ c, checkins }: { c: Commitment; checkins: Checkin[] | null }) {
  if (!checkins) return <div className="timeline skel-line" aria-hidden />;
  const dots = timeline(c, checkins);
  const notes = checkins.filter((k) => k.note).sort((a, b) => b.week_number - a.week_number);
  return (
    <div className="timeline-wrap">
      <div className="timeline-label">Weekly check-ins</div>
      <ol className="timeline" aria-label="Weekly check-ins">
        {dots.map((d) => (
          <li key={d.week} className={`dot dot-${d.kind}`} title={`Week ${d.week}: ${LABEL[d.kind]}`}>
            <span className="visually-hidden">{`Week ${d.week}: ${LABEL[d.kind]}`}</span>
          </li>
        ))}
      </ol>
      {notes.length > 0 && (
        <ul className="notes-log">
          {notes.map((k) => (
            <li key={k.week_number}>
              <span className="notes-week">Week {k.week_number}</span> {k.note}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
