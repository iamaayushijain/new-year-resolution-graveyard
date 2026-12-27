"use client";

import { CalendarClock, Flame } from "lucide-react";
import { dueParts } from "@/lib/format";
import type { Commitment, VoteType } from "@/lib/types";
import { useWall } from "./WallProvider";
import { lastSeenBadge, streakLine } from "@/lib/checkins";
import { SaveIcon } from "./SaveButton";
import { Score, VoteBar, VoteButtons } from "./Vote";

export function NoteBody({
  c,
  mine,
  onVote,
  onOpen,
  compact = false,
}: {
  c: Commitment;
  mine?: VoteType;
  onVote: (v: VoteType) => void;
  onOpen: () => void;
  compact?: boolean;
}) {
  const due = dueParts(c.deadline);
  const badge = lastSeenBadge(c);
  const { isMine } = useWall();
  return (
    <>
      <button type="button" className="note-open" onClick={onOpen} aria-label={`${c.nickname}: ${c.commitment_text}. Open.`}>
        <div className="note-top">
          <span className="note-name">
            {c.nickname}
          </span>
          {isMine(c.id) && <span className="badge badge-mine">Yours</span>}
          {c.moderation === "hidden" && <span className="badge badge-warn">Hidden while it&apos;s reviewed</span>}
          {badge && <span className={`badge ${c.checkin_status === "inactive" ? "badge-inactive" : "badge-warn"}`}>{badge}</span>}
          {c.status === "survived" && <span className="badge badge-survived">Survived</span>}
          {c.status === "dead" && <span className="badge badge-dead">In the graveyard</span>}
        </div>
        <div className={`note-goal hand${c.commitment_text.length > 70 ? " note-goal-long" : ""}`}>{c.commitment_text}</div>
        <div className="note-due">
          <CalendarClock size={15} strokeWidth={2.2} aria-hidden />
          <span>
            {due.date}
            {c.status === "alive" && ` · ${due.left}`}
          </span>
        </div>
        <div className="note-streak">
          <Flame size={14} strokeWidth={2.2} aria-hidden />
          <span>{streakLine(c)}</span>
        </div>
        {c.context && <div className="note-context">{c.context}</div>}
        {c.status === "dead" ? (
          <div className="note-cause"><span>Cause of death:</span> {c.cause_of_death}</div>
        ) : (
          <>
            <Score c={c} />
            <VoteBar c={c} />
          </>
        )}
      </button>
      <SaveIcon id={c.id} />
      {c.status === "alive" && <VoteButtons c={c} mine={mine} onVote={onVote} compact={compact} />}
    </>
  );
}
