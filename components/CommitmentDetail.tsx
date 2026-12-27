"use client";

import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { useEffect, useState } from "react";
import { getTimeline } from "@/app/actions";
import { dueParts, longDate } from "@/lib/format";
import { believePct, type Checkin, type Commitment, type VoteType } from "@/lib/types";
import { streakLine, weeksSurvived } from "@/lib/checkins";
import { ReportButton } from "./ReportButton";
import { SaveButton } from "./SaveButton";
import { ShareButtons } from "./ShareButtons";
import { Timeline } from "./Timeline";
import { VoteBar, VoteButtons } from "./Vote";

// Full view of one card: votes, check-in timeline, notes, and for dead
// cards, how it died.
export function CommitmentDetail({
  c,
  mine,
  onVote,
  showPageLink = true,
}: {
  c: Commitment;
  mine?: VoteType;
  onVote: (v: VoteType) => void;
  showPageLink?: boolean;
}) {
  const pct = believePct(c);
  const total = c.believe_count + c.doubt_count;
  const due = dueParts(c.deadline);
  const [checkins, setCheckins] = useState<Checkin[] | null>(null);

  useEffect(() => {
    let live = true;
    getTimeline(c.id).then((k) => live && setCheckins(k)).catch(() => live && setCheckins([]));
    return () => {
      live = false;
    };
  }, [c.id, c.total_checkins, c.status]);

  const weeks = weeksSurvived(c);

  return (
    <div>
      <div className="note-name">
        {c.nickname}
        {c.status === "survived" && <span className="badge badge-survived" style={{ marginLeft: 8 }}>Survived</span>}
      </div>
      <div className="note-goal hand">{c.commitment_text}</div>
      <div className="note-due">
        <CalendarClock size={16} strokeWidth={2.2} aria-hidden />
        By {longDate(c.deadline)}
        {c.status === "alive" && ` · ${due.left}`}
      </div>
      {c.context && <p className="note-context" style={{ fontSize: ".95rem" }}>{c.context}</p>}

      {c.status === "dead" && (
        <div className="death">
          <div><span className="death-k">Died</span> {c.death_date}</div>
          <div><span className="death-k">Cause of death</span> {c.cause_of_death}</div>
          <div><span className="death-k">Lasted</span> {weeks} {weeks === 1 ? "week" : "weeks"} on the wall</div>
        </div>
      )}

      <div className="note-score" style={{ marginTop: 18 }}>
        {pct === null ? (
          <span className="note-pct-label" style={{ fontSize: "1rem" }}>
            {c.status === "alive" ? "No votes yet. Be the first." : "Nobody voted on this one."}
          </span>
        ) : (
          <>
            <span className="note-pct">{pct}%</span>
            <span className="note-pct-label">
              {c.status === "alive" ? "believe they'll do it" : c.status === "dead" ? "believed in them" : "believed in them, and they were right"}
            </span>
          </>
        )}
      </div>
      <VoteBar c={c} />
      {total > 0 && (
        <div className="breakdown">
          <span className="b">{c.believe_count} believe</span>
          <span className="d">{c.doubt_count} doubt</span>
        </div>
      )}
      {c.status === "alive" && <VoteButtons c={c} mine={mine} onVote={onVote} size={20} />}

      <p className="note-streak" style={{ marginTop: 18 }}>{streakLine(c)}</p>
      <Timeline c={c} checkins={checkins} />

      {c.status === "dead" && (
        <p className="rip">
          Rest in peace. {weeks === 0 ? "It didn't make it a week." : `${c.nickname} made it ${weeks} ${weeks === 1 ? "week" : "weeks"}. That's more than most.`}
        </p>
      )}

      <div className="dialog-links">
        <SaveButton id={c.id} />
        <ShareButtons c={c} />
        {showPageLink && (
          <Link href={`/c/${c.id}`} className="btn btn-plain btn-small" prefetch>
            Open its page
          </Link>
        )}
        <ReportButton id={c.id} />
      </div>
    </div>
  );
}
