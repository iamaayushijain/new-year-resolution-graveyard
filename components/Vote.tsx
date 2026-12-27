"use client";

import { motion } from "framer-motion";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { believePct, type Commitment, type VoteType } from "@/lib/types";

export function VoteBar({ c }: { c: Commitment }) {
  const pct = believePct(c);
  if (pct === null) return <div className="bar is-empty" aria-hidden />;
  return (
    <div className="bar" aria-hidden>
      <motion.div
        className="bar-doubt"
        initial={false}
        animate={{ width: `${100 - pct}%` }}
        transition={{ duration: 0.28, ease: "easeOut" }}
      />
      <motion.div
        className="bar-fill"
        initial={false}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.28, ease: "easeOut" }}
        style={pct === 100 || pct === 0 ? { borderRight: 0 } : undefined}
      />
    </div>
  );
}

export function Score({ c }: { c: Commitment }) {
  const pct = believePct(c);
  const total = c.believe_count + c.doubt_count;
  return (
    <div className="note-score">
      {pct === null ? (
        <span className="note-pct-label">No votes yet</span>
      ) : (
        <>
          <span className="note-pct">{pct}%</span>
          <span className="note-pct-label">
            believe · {total} {total === 1 ? "vote" : "votes"}
          </span>
        </>
      )}
    </div>
  );
}

export function VoteButtons({
  c,
  mine,
  onVote,
  size = 18,
  compact = false,
}: {
  c: Commitment;
  mine?: VoteType;
  onVote: (v: VoteType) => void;
  size?: number;
  compact?: boolean;
}) {
  return (
    <div className={`votes${compact ? " votes-compact" : ""}`} onPointerDown={(e) => e.stopPropagation()}>
      <motion.button
        type="button"
        className="vote vote-believe"
        aria-pressed={mine === "believe"}
        aria-label={`I believe ${c.nickname} will do it (${c.believe_count})`}
        whileTap={{ scale: 0.94 }}
        onClick={(e) => {
          e.stopPropagation();
          onVote("believe");
        }}
      >
        <motion.span
          key={mine === "believe" ? "on" : "off"}
          initial={mine === "believe" ? { scale: 0.6, rotate: -12 } : false}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 600, damping: 18 }}
          style={{ display: "inline-flex" }}
        >
          <ThumbsUp size={size} strokeWidth={2.2} fill={mine === "believe" ? "currentColor" : "none"} />
        </motion.span>
        {!compact && "Believe "}<span>{c.believe_count}</span>
      </motion.button>
      <motion.button
        type="button"
        className="vote vote-doubt"
        aria-pressed={mine === "doubt"}
        aria-label={`I doubt ${c.nickname} will do it (${c.doubt_count})`}
        whileTap={{ scale: 0.94 }}
        onClick={(e) => {
          e.stopPropagation();
          onVote("doubt");
        }}
      >
        <motion.span
          key={mine === "doubt" ? "on" : "off"}
          initial={mine === "doubt" ? { scale: 0.6, rotate: 12 } : false}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 600, damping: 18 }}
          style={{ display: "inline-flex" }}
        >
          <ThumbsDown size={size} strokeWidth={2.2} fill={mine === "doubt" ? "currentColor" : "none"} />
        </motion.span>
        {!compact && "Doubt "}<span>{c.doubt_count}</span>
      </motion.button>
    </div>
  );
}
