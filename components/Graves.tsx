"use client";

import type { GraveSort } from "@/lib/types";
import { weeksSurvived } from "@/lib/checkins";
import { useWall } from "./WallProvider";

const SORTS: [GraveSort, string][] = [
  ["fresh", "Fresh graves"],
  ["lasted", "Lasted longest"],
  ["believed", "Most believed in"],
];

// Cards whose owners buried them, or that expired. Same cards as the wall, just dead.
export function Graves({ limit }: { limit?: number }) {
  const { graves, setOpenId, graveSort, setGraveSort } = useWall();
  const list = limit ? graves.slice(0, limit) : graves;

  return (
    <>
      <div className="filter-row" role="group" aria-label="Sort the graveyard" style={{ marginBottom: 22 }}>
        {SORTS.map(([k, label]) => (
          <button key={k} type="button" className="chip chip-dark" aria-pressed={graveSort === k} onClick={() => setGraveSort(k)}>
            {label}
          </button>
        ))}
      </div>
      {graves.length === 0 ? (
        <p className="section-lede">Nothing has died yet. When someone breaks their goal, they bury it here. Goals that miss too many check-ins end up here too.</p>
      ) : (
        <ul className="graves">
          {list.map((c) => {
            const weeks = weeksSurvived(c);
            return (
              <li key={c.id}>
                <button type="button" className="grave" onClick={() => setOpenId(c.id)}>
                  <span className="grave-who">
                    {c.nickname}
                  </span>
                  <span className="grave-title hand">{c.commitment_text}</span>
                  <span className="grave-date">Died {c.death_date}</span>
                  <span className="grave-date">
                    Lasted {weeks} {weeks === 1 ? "week" : "weeks"} · {c.believe_count} believed
                  </span>
                  <span className="grave-cause">
                    <span>Cause of death:</span> {c.cause_of_death}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
