"use client";

import Link from "next/link";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Crosshair, Minus, Plus } from "lucide-react";
import { colourFor, hashOf } from "@/lib/format";
import type { Commitment, VoteType } from "@/lib/types";
import { NoteBody } from "./NoteBody";
import { useWall } from "./WallProvider";

// A pannable, zoomable cork board, like a whiteboard tool:
//  - drag (mouse or one finger) to move around
//  - pinch, Ctrl/Cmd + scroll, or the +/- buttons to zoom
//  - once you click into the board, scrolling moves the board too;
//    click outside (or press Esc) and scrolling goes back to the page
//  - arrow keys pan when the board has focus

const CELL_W = 290;
const CELL_H = 372;
const MIN_Z = 0.35;
const MAX_Z = 1.6;

type View = { x: number; y: number; z: number };
type Placed = { c: Commitment; x: number; y: number; w: number; rot: number };

const FOCUS_W = 330;

// Grid cells ordered outward from the centre (wider than tall), so the top of
// the current sort sits in the middle of the screen and the rest spreads out.
function spiralCells(n: number) {
  const r = Math.ceil(Math.sqrt(n)) + 2;
  const cells: [number, number][] = [];
  for (let gx = -r; gx <= r; gx++) for (let gy = -r; gy <= r; gy++) cells.push([gx, gy]);
  cells.sort((a, b) => a[0] * a[0] * 0.55 + a[1] * a[1] - (b[0] * b[0] * 0.55 + b[1] * b[1]) || a[1] - b[1] || a[0] - b[0]);
  return cells.slice(0, n);
}

function layout(list: Commitment[], focusId?: string): Placed[] {
  const cells = spiralCells(list.length);
  return list.map((c, i) => {
    const h = hashOf(c.id);
    const [gx, gy] = cells[i];
    if (c.id === focusId) return { c, x: -FOCUS_W / 2, y: -190, w: FOCUS_W, rot: 0 };
    const jx = ((h % 29) - 14) * 1.1;
    const jy = (((h >> 6) % 25) - 12) * 1.1;
    const len = c.commitment_text.length + (c.context?.length ?? 0) * 0.4;
    const w = len > 70 ? 252 : len > 36 ? 240 : 228;
    const rot = (((h >> 11) % 9) - 4) * 0.45;
    // The highlighted note is bigger, so everything else moves out to make room.
    const outX = focusId ? Math.sign(gx) * 60 : 0;
    const outY = focusId ? (gy < 0 ? -135 : gy > 0 ? 90 : 0) : 0;
    return { c, x: gx * CELL_W + jx - w / 2 + outX, y: gy * CELL_H + jy - 150 + outY, w, rot };
  });
}

const BoardNote = memo(function BoardNote({
  p,
  mine,
  onVote,
  onOpen,
  index,
  focus = false,
  isNew = false,
}: {
  p: Placed;
  mine?: VoteType;
  onVote: (id: string, v: VoteType) => void;
  onOpen: (id: string) => void;
  index: number;
  focus?: boolean;
  isNew?: boolean;
}) {
  return (
    <article
      className={`note ${p.c.status === "dead" ? "note-grave" : colourFor(p.c.id)}${focus ? " note-focus" : ""}${isNew ? " note-new" : ""}`}
      style={{
        width: p.w,
        transform: `translate(${p.x}px, ${p.y}px) rotate(${p.rot}deg)`,
        animationDelay: `${Math.min(index, 40) * 18}ms`,
      }}
    >
      <NoteBody c={p.c} mine={mine} onVote={(v) => onVote(p.c.id, v)} onOpen={() => onOpen(p.c.id)} compact />
    </article>
  );
});

export function Board({ focusId, isNew }: { focusId?: string; isNew?: boolean }) {
  const { board, myVotes, vote, setOpenId, all, browsing, scope, sort, category, name } = useWall();
  const friends = scope === "friends";
  const focused = focusId ? all.find((c) => c.id === focusId) : undefined;
  // The shared goal stays in the middle whatever the filters say.
  const visible = useMemo(
    () => (focused ? [focused, ...board.filter((c) => c.id !== focused.id)] : board),
    [board, focused],
  );
  const anyAlive = all.some((c) => c.status === "alive");
  const boardRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const view = useRef<View>({ x: 0, y: 0, z: 1 });
  const [cull, setCull] = useState<View & { w: number; h: number }>({ x: 0, y: 0, z: 1, w: 1600, h: 900 });
  const [active, setActive] = useState(false);
  const [dragging, setDragging] = useState(false);
  const moved = useRef(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; z: number } | null>(null);
  const cullTimer = useRef<number | undefined>(undefined);

  const placed = useMemo(() => layout(visible, focusId), [visible, focusId]);

  const apply = useCallback(() => {
    const v = view.current;
    if (worldRef.current) worldRef.current.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.z})`;
    window.clearTimeout(cullTimer.current);
    cullTimer.current = window.setTimeout(() => {
      const el = boardRef.current;
      if (el) setCull({ ...view.current, w: el.clientWidth, h: el.clientHeight });
    }, 90);
  }, []);

  const centre = useCallback(() => {
    const el = boardRef.current;
    if (!el) return;
    const z = el.clientWidth < 720 ? 0.82 : 1;
    const note = el.querySelector<HTMLElement>(".note-focus");
    if (note) {
      // Fit the whole shared note between the title and the button below it.
      const top = el.clientWidth < 1040 ? 116 : 24;
      const room = el.clientHeight - top - 88;
      const fit = Math.max(0.6, Math.min(z, room / note.offsetHeight));
      view.current = { x: el.clientWidth / 2, y: top + room / 2 - (note.offsetHeight / 2 - 190) * fit, z: fit };
      apply();
      return;
    }
    view.current = { x: el.clientWidth / 2, y: el.clientHeight / 2 + (el.clientWidth < 720 ? 40 : 10), z };
    apply();
  }, [apply]);

  useLayoutEffect(() => {
    centre();
  }, [centre]);

  // Re-centre when the filter or sort changes, so the best matches are in view.
  // Not when a card changes: a vote, yours or a stranger's, shouldn't move you.
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    centre();
  }, [sort, category, name, centre]);

  useEffect(() => {
    const onResize = () => apply();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [apply]);

  const zoomAt = useCallback(
    (factor: number, cx: number, cy: number) => {
      const v = view.current;
      const z = Math.min(MAX_Z, Math.max(MIN_Z, v.z * factor));
      const k = z / v.z;
      view.current = { z, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k };
      apply();
    },
    [apply],
  );

  // Wheel: needs a non-passive listener to be able to preventDefault.
  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const rect = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        zoomAt(Math.exp(-e.deltaY * 0.0025), e.clientX - rect.left, e.clientY - rect.top);
        return;
      }
      const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (!active && !horizontal) return; // let the page scroll
      e.preventDefault();
      view.current.x -= e.deltaX;
      view.current.y -= active ? e.deltaY : 0;
      apply();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [active, apply, zoomAt]);

  // Deactivate when clicking elsewhere or when the board scrolls out of view.
  useEffect(() => {
    if (!active) return;
    const el = boardRef.current;
    const off = (e: PointerEvent) => {
      if (el && !el.contains(e.target as Node)) setActive(false);
    };
    const io = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio < 0.6) setActive(false);
    }, { threshold: [0.6] });
    if (el) io.observe(el);
    window.addEventListener("pointerdown", off);
    return () => {
      window.removeEventListener("pointerdown", off);
      io.disconnect();
    };
  }, [active]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if ((e.target as HTMLElement).closest(".board-overlay")) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved.current = false;
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), z: view.current.z };
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const next = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, next);

    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const rect = boardRef.current!.getBoundingClientRect();
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const target = (pinch.current.z * dist) / pinch.current.dist;
      zoomAt(target / view.current.z, (a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top);
      moved.current = true;
      return;
    }

    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    if (!moved.current) {
      // Small threshold so taps on notes and buttons still count as clicks.
      const start = prev;
      if (Math.abs(dx) + Math.abs(dy) < 3 && !dragging) {
        pointers.current.set(e.pointerId, start);
        return;
      }
      moved.current = true;
      setDragging(true);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
    view.current.x += dx;
    view.current.y += dy;
    apply();
  };

  const endPointer = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 0) {
      setDragging(false);
      setActive(true);
    }
  };

  // Swallow the click that ends a drag, so dragging across a note doesn't open it.
  const onClickCapture = (e: React.MouseEvent) => {
    if (moved.current) {
      e.stopPropagation();
      e.preventDefault();
      moved.current = false;
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.target !== boardRef.current) return;
    const step = 80;
    const k = e.key;
    if (k === "Escape") return setActive(false);
    if (k === "ArrowLeft") view.current.x += step;
    else if (k === "ArrowRight") view.current.x -= step;
    else if (k === "ArrowUp") view.current.y += step;
    else if (k === "ArrowDown") view.current.y -= step;
    else if (k === "+" || k === "=") return zoomAt(1.2, boardRef.current!.clientWidth / 2, boardRef.current!.clientHeight / 2);
    else if (k === "-") return zoomAt(1 / 1.2, boardRef.current!.clientWidth / 2, boardRef.current!.clientHeight / 2);
    else return;
    e.preventDefault();
    apply();
  };

  // Only mount notes near the visible area (plus a margin) so big boards stay fast.
  const inView = useMemo(() => {
    const margin = 700;
    const left = (-cull.x - margin) / cull.z;
    const top = (-cull.y - margin) / cull.z;
    const right = (cull.w - cull.x + margin) / cull.z;
    const bottom = (cull.h - cull.y + margin) / cull.z;
    return placed.filter((p) => p.x + p.w > left && p.x < right && p.y + 340 > top && p.y < bottom);
  }, [placed, cull]);

  const zoomBtn = (f: number) => {
    const el = boardRef.current!;
    zoomAt(f, el.clientWidth / 2, el.clientHeight / 2);
  };

  return (
    <div
      ref={boardRef}
      className={`board${dragging ? " is-dragging" : ""}${active ? " is-active" : ""}`}
      tabIndex={0}
      aria-label="Board of goals. Drag or use arrow keys to move around."
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endPointer}
      onPointerCancel={endPointer}
      onClickCapture={onClickCapture}
      onKeyDown={onKeyDown}
    >
      <div ref={worldRef} className="board-world">
        {inView.map((p, i) => (
          <BoardNote key={p.c.id} p={p} index={i} mine={myVotes[p.c.id]} onVote={vote} onOpen={setOpenId} focus={p.c.id === focusId} isNew={isNew && p.c.id === focusId} />
        ))}
        {visible.length === 0 && (
          <article className="note c-yellow" style={{ width: 300, transform: "translate(-150px, -120px)" }}>
            <div className="note-goal hand" style={{ fontSize: "1.6rem" }}>
              {friends ? "Nobody's here yet" : !anyAlive ? "Be the first to put your 2027 on the wall" : "No goals match these filters"}
            </div>
            {friends && <p style={{ margin: 0 }}>Tap the bookmark on a friend&apos;s goal and it shows up here. Your own goals are added for you.</p>}
            {(friends || !anyAlive) && (
              <Link href={friends ? "/" : "/submit"} className="btn" style={{ marginTop: 12 }}>
                {friends ? "Find your friends" : "Add your goal"}
              </Link>
            )}
          </article>
        )}
      </div>

      <div className="board-overlay board-title">
        <h1 className="hand">
          {focused ? `${focused.nickname}'s goal for 2027` : friends ? "You and your friends" : "Goals for 2027"}
        </h1>
        <p>
          {focused
            ? `${focused.status === "alive" ? "Do you believe them?" : focused.status === "dead" ? "This one didn't make it." : "They did it."} Drag to see everyone else's.`
            : friends
              ? "Private. Only you can see this board."
              : "Drag to look around. Tap a note to vote."}
        </p>
        {!focused && (
          <nav className="board-tabs" aria-label="Boards">
            <Link href="/" aria-current={friends ? undefined : "page"}>Public</Link>
            <Link href="/friends" aria-current={friends ? "page" : undefined}>Friends</Link>
          </nav>
        )}
      </div>

      <div className="board-overlay board-tools">
        <button type="button" className="icon-btn" aria-label="Zoom in" onClick={() => zoomBtn(1.25)}>
          <Plus size={18} />
        </button>
        <button type="button" className="icon-btn" aria-label="Zoom out" onClick={() => zoomBtn(0.8)}>
          <Minus size={18} />
        </button>
        <button type="button" className="icon-btn" aria-label="Back to the middle" onClick={centre}>
          <Crosshair size={18} />
        </button>
      </div>

      {(anyAlive || visible.length > 0) && (
        <div className="board-overlay board-add">
          <Link href="/submit" className="btn">
            <Plus size={18} strokeWidth={2.6} /> Add your goal
          </Link>
        </div>
      )}

      <div className="board-overlay board-meta" aria-live="polite">
        {visible.length} {visible.length === 1 ? "goal" : "goals"}
        {browsing && browsing > 1 ? ` · ${browsing} people here now` : ""}
      </div>
    </div>
  );
}
