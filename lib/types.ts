export const CATEGORIES = [
  "health",
  "money",
  "career",
  "relationships",
  "habits",
  "creative",
  "learning",
] as const;
export type Category = (typeof CATEGORIES)[number];

export type VoteType = "believe" | "doubt";
export type Status = "alive" | "dead" | "survived";
export type CheckinStatus = "active" | "missed_1" | "missed_2" | "missed_3" | "inactive";

// Public shape of a card. Never includes user_id or the owner's email.
export type Commitment = {
  id: string;
  nickname: string;
  commitment_text: string;
  deadline: string; // yyyy-mm-dd
  context: string | null;
  category: Category;
  believe_count: number;
  doubt_count: number;
  created_at: string;
  status: Status;
  death_date: string | null;
  cause_of_death: string | null;
  died_at: string | null;
  survived_at: string | null;
  current_streak: number;
  total_checkins: number;
  consecutive_misses: number;
  last_checkin_at: string | null;
  checkin_status: CheckinStatus;
  moderation: "visible" | "hidden" | "approved"; // hidden: reported, waiting for review
};

export type Checkin = {
  week_number: number; // which of the 7 check-ins
  status: "alive" | "dead";
  note: string | null;
  created_at: string;
};

export type User = { id: string; email: string; name: string };

// What the signed-in visitor has on their private board. Ids only.
export type Me = { signedIn: boolean; mine: string[]; saved: string[] };

export type SortKey =
  | "hot"
  | "believed"
  | "doubted"
  | "streaks"
  | "underdogs"
  | "dying"
  | "ending";

export type GraveSort = "fresh" | "lasted" | "believed";

export function believePct(c: Pick<Commitment, "believe_count" | "doubt_count">) {
  const total = c.believe_count + c.doubt_count;
  return total === 0 ? null : Math.round((c.believe_count / total) * 100);
}
