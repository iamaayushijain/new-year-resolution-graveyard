"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { bookmarkAction, getMe, voteAction } from "@/app/actions";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { believePct, type Category, type Commitment, type GraveSort, type Me, type SortKey, type VoteType } from "@/lib/types";
import { ACCOUNT_CHANGED } from "./Account";

// Which cards this page is about:
//  - public:  everyone's, and new ones appear live
//  - friends: the visitor's own and the ones they saved, alive or not
//  - list:    exactly the cards the page passed in
export type Scope = "public" | "friends" | "list";

const PENDING_SAVE = "save-after-signin";

type Ctx = {
  scope: Scope;
  all: Commitment[];
  board: Commitment[]; // alive cards, filtered + sorted
  graves: Commitment[]; // dead cards, sorted
  myVotes: Record<string, VoteType>;
  vote: (id: string, v: VoteType) => void;
  sort: SortKey;
  setSort: (s: SortKey) => void;
  category: Category | "all";
  setCategory: (c: Category | "all") => void;
  name: string; // only goals by people whose name contains this
  setName: (n: string) => void;
  graveSort: GraveSort;
  setGraveSort: (g: GraveSort) => void;
  openId: string | null;
  setOpenId: (id: string | null) => void;
  upsert: (c: Commitment) => void;
  browsing: number | null;
  error: string | null;
  isMine: (id: string) => boolean;
  isSaved: (id: string) => boolean;
  toggleSave: (id: string) => void;
  askSignIn: string | null; // card they tried to save while signed out
  setAskSignIn: (id: string | null) => void;
  saveAfterSignIn: () => void;
};

const WallCtx = createContext<Ctx | null>(null);
export function useWall() {
  const c = useContext(WallCtx);
  if (!c) throw new Error("useWall outside provider");
  return c;
}

const total = (c: Commitment) => c.believe_count + c.doubt_count;
// Share of votes, smoothed so 1/1 doesn't beat 90/100.
const share = (c: Commitment, k: "believe_count" | "doubt_count") => (c[k] + 1) / (total(c) + 2);
const lastActive = (c: Commitment) => (c.last_checkin_at && c.last_checkin_at > c.created_at ? c.last_checkin_at : c.created_at);

function applySort(list: Commitment[], sort: SortKey) {
  const today = new Date().toISOString().slice(0, 10);
  switch (sort) {
    case "believed":
      return [...list].sort((a, b) => share(b, "believe_count") - share(a, "believe_count") || total(b) - total(a));
    case "doubted":
      return [...list].sort((a, b) => share(b, "doubt_count") - share(a, "doubt_count") || total(b) - total(a));
    case "streaks":
      return [...list].sort((a, b) => b.current_streak - a.current_streak || b.total_checkins - a.total_checkins);
    case "underdogs":
      // Mostly doubted, but still alive and still checking in.
      return list
        .filter((c) => (believePct(c) ?? 100) <= 45 && c.current_streak >= 2)
        .sort((a, b) => share(b, "doubt_count") * b.current_streak - share(a, "doubt_count") * a.current_streak);
    case "dying":
      return list
        .filter((c) => c.consecutive_misses >= 1)
        .sort((a, b) => b.consecutive_misses - a.consecutive_misses || total(b) - total(a));
    case "ending":
      return list.filter((c) => c.deadline >= today).sort((a, b) => a.deadline.localeCompare(b.deadline));
    case "hot":
    default:
      return [...list].sort((a, b) => lastActive(b).localeCompare(lastActive(a)));
  }
}

export function WallProvider({
  initial,
  scope = "public",
  initialMe = null,
  children,
}: {
  initial: Commitment[];
  scope?: Scope;
  initialMe?: Me | null;
  children: React.ReactNode;
}) {
  const [all, setAll] = useState(initial);
  const [myVotes, setMyVotes] = useState<Record<string, VoteType>>({});
  const [sort, setSort] = useState<SortKey>("hot");
  const [category, setCategory] = useState<Category | "all">("all");
  const [name, setName] = useState("");
  const [graveSort, setGraveSort] = useState<GraveSort>("fresh");
  const [openId, setOpenId] = useState<string | null>(null);
  const [browsing, setBrowsing] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(initialMe);
  const [askSignIn, setAskSignIn] = useState<string | null>(null);
  const meRequest = useRef<Promise<Me | null> | null>(null);
  const pending = useRef(new Map<string, number>()); // ignore realtime echoes mid-vote

  useEffect(() => setAll(initial), [initial]);
  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 5000);
    return () => clearTimeout(t);
  }, [error]);

  // Private board -----------------------------------------------------------------

  const setSaved = useCallback((id: string, on: boolean) => {
    setMe((m) => m && { ...m, saved: on ? [...new Set([id, ...m.saved])] : m.saved.filter((x) => x !== id) });
  }, []);

  const save = useCallback(
    async (id: string, on: boolean) => {
      setSaved(id, on);
      const res = await bookmarkAction(id, on).catch(() => ({ ok: false as const, error: "failed" as const }));
      if (res.ok) return;
      setSaved(id, !on);
      if (res.error === "signin") setAskSignIn(id);
      else setError(on ? "That didn't save. Try again." : "That didn't come off your board. Try again.");
    },
    [setSaved],
  );

  const toggleSave = useCallback(
    async (id: string) => {
      const now = me ?? (await meRequest.current);
      if (now && !now.signedIn) return setAskSignIn(id);
      save(id, !now?.saved.includes(id));
    },
    [me, save],
  );

  const saveAfterSignIn = useCallback(() => {
    if (askSignIn) sessionStorage.setItem(PENDING_SAVE, askSignIn);
  }, [askSignIn]);

  const loadMe = useCallback(() => {
    meRequest.current = getMe()
      .then(({ votes, ...m }) => {
        setMyVotes((v) => ({ ...votes, ...v }));
        setMe(m);
        if (m.signedIn) setAskSignIn(null);
        // Finish the save they started before signing in.
        const id = sessionStorage.getItem(PENDING_SAVE);
        if (id && m.signedIn) {
          sessionStorage.removeItem(PENDING_SAVE);
          if (!m.saved.includes(id) && !m.mine.includes(id)) save(id, true);
        }
        return m;
      })
      .catch(() => null);
  }, [save]);

  useEffect(() => {
    if (!meRequest.current) loadMe();
    window.addEventListener(ACCOUNT_CHANGED, loadMe); // signed in or out in another tab
    return () => window.removeEventListener(ACCOUNT_CHANGED, loadMe);
  }, [loadMe]);

  const mineSet = useMemo(() => new Set(me?.mine), [me?.mine]);
  const savedSet = useMemo(() => new Set(me?.saved), [me?.saved]);
  const isMine = useCallback((id: string) => mineSet.has(id), [mineSet]);
  const isSaved = useCallback((id: string) => savedSet.has(id), [savedSet]);

  const board = useMemo(() => {
    if (scope !== "friends") {
      const who = name.trim().toLowerCase();
      const match = (c: Commitment) =>
        c.status === "alive" && (category === "all" || c.category === category) && c.nickname.toLowerCase().includes(who);
      return applySort(all.filter(match), sort);
    }
    // Everything they saved stays put, whether it's alive, dead or done.
    const list = applySort(all.filter((c) => mineSet.has(c.id) || savedSet.has(c.id)), "hot");
    return [...list.filter((c) => c.status === "alive"), ...list.filter((c) => c.status !== "alive")];
  }, [scope, all, mineSet, savedSet, category, name, sort]);
  const graves = useMemo(() => {
    const dead = all.filter((c) => c.status === "dead" && (category === "all" || c.category === category));
    if (graveSort === "lasted") {
      const life = (c: Commitment) => new Date(c.died_at!).getTime() - new Date(c.created_at).getTime();
      return dead.sort((a, b) => life(b) - life(a));
    }
    if (graveSort === "believed") return dead.sort((a, b) => b.believe_count - a.believe_count);
    return dead.sort((a, b) => (b.died_at ?? "").localeCompare(a.died_at ?? ""));
  }, [all, category, graveSort]);

  const vote = useCallback(
    (id: string, v: VoteType) => {
      const before = all.find((c) => c.id === id);
      if (!before || before.status !== "alive") return;
      const prevVote = myVotes[id];
      const next: VoteType | null = prevVote === v ? null : v; // click again to undo

      const patch = (c: Commitment): Commitment => {
        let { believe_count, doubt_count } = c;
        if (prevVote === "believe") believe_count--;
        if (prevVote === "doubt") doubt_count--;
        if (next === "believe") believe_count++;
        if (next === "doubt") doubt_count++;
        return { ...c, believe_count, doubt_count };
      };
      setAll((list) => list.map((c) => (c.id === id ? patch(c) : c)));
      setMyVotes((m) => {
        const copy = { ...m };
        if (next) copy[id] = next;
        else delete copy[id];
        return copy;
      });
      setError(null);
      pending.current.set(id, (pending.current.get(id) ?? 0) + 1);

      voteAction(id, next)
        .then((res) => {
          if (!res.ok) throw new Error("limit");
          const { ok: _ok, ...counts } = res;
          setAll((list) => list.map((c) => (c.id === id ? { ...c, ...counts } : c)));
        })
        .catch((e) => {
          setAll((list) => list.map((c) => (c.id === id ? before : c)));
          setMyVotes((m) => {
            const copy = { ...m };
            if (prevVote) copy[id] = prevVote;
            else delete copy[id];
            return copy;
          });
          setError(
            e instanceof Error && e.message === "limit"
              ? "Lots of people on your connection have already voted on this one."
              : "Your vote didn't go through. Try again.",
          );
        })
        .finally(() => {
          const n = (pending.current.get(id) ?? 1) - 1;
          if (n <= 0) pending.current.delete(id);
          else pending.current.set(id, n);
        });
    },
    [all, myVotes],
  );

  // Strangers' new cards only belong on the public board.
  const upsert = useCallback(
    (c: Commitment) => {
      setAll((list) => {
        if (list.some((x) => x.id === c.id)) return list.map((x) => (x.id === c.id ? { ...x, ...c } : x));
        // Only whole cards: a partial update for a card we don't have can't be shown.
        return scope === "public" && c.commitment_text && c.believe_count !== undefined ? [c, ...list] : list;
      });
    },
    [scope],
  );

  // Live counts, streaks, deaths and new cards from everyone else.
  useEffect(() => {
    const sb = supabaseBrowser();
    const clean = (row: Record<string, unknown>) => {
      const { user_id: _u, is_featured: _f, ...rest } = row;
      return rest as unknown as Commitment;
    };
    const channel = sb
      .channel("board")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "commitments" }, (payload) => {
        const row = clean(payload.new);
        if (pending.current.has(row.id)) {
          const { believe_count: _b, doubt_count: _d, ...rest } = row;
          upsert(rest as Commitment);
        } else upsert(row);
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "commitments" }, (payload) =>
        upsert(clean(payload.new)),
      );
    const presence = sb.channel("browsing", { config: { presence: { key: crypto.randomUUID() } } });
    presence
      .on("presence", { event: "sync" }, () => setBrowsing(Object.keys(presence.presenceState()).length))
      .subscribe((status) => {
        if (status === "SUBSCRIBED") presence.track({ at: Date.now() });
      });
    channel.subscribe();
    return () => {
      sb.removeChannel(channel);
      sb.removeChannel(presence);
    };
  }, [upsert]);

  const value: Ctx = {
    scope, all, board, graves, myVotes, vote, sort, setSort, category, setCategory, name, setName,
    graveSort, setGraveSort, openId, setOpenId, upsert, browsing, error,
    isMine, isSaved, toggleSave, askSignIn, setAskSignIn, saveAfterSignIn,
  };
  return <WallCtx.Provider value={value}>{children}</WallCtx.Provider>;
}
