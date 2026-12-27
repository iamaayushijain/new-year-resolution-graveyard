"use client";

import { CATEGORIES, type SortKey } from "@/lib/types";
import { useWall } from "./WallProvider";

const SORTS: [SortKey, string][] = [
  ["hot", "Hot right now"],
  ["believed", "Most believed"],
  ["doubted", "Most doubted"],
  ["streaks", "Longest streaks"],
  ["underdogs", "Underdogs"],
  ["dying", "Dying"],
  ["ending", "Ending soon"],
];

function Row<T extends string>({ label, items, value, set }: { label: string; items: [T, string][]; value: T; set: (v: T) => void }) {
  return (
    <div className="filter-row" role="group" aria-label={label}>
      <span className="filter-row-label">{label}</span>
      {items.map(([k, text]) => (
        <button key={k} type="button" className="chip" aria-pressed={value === k} onClick={() => set(k)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function Filters() {
  const { sort, setSort, category, setCategory, name, setName } = useWall();
  return (
    <div className="filters">
      <div className="filter-row">
        <label className="filter-row-label" htmlFor="filter-name">Name</label>
        <input
          id="filter-name"
          type="search"
          className="name-filter"
          placeholder="Find a friend"
          autoComplete="off"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <Row label="Sort" items={SORTS} value={sort} set={setSort} />
      <Row
        label="Category"
        items={[["all", "All"], ...CATEGORIES.map((c) => [c, c[0].toUpperCase() + c.slice(1)] as [string, string])] as [string, string][]}
        value={category}
        set={(v) => setCategory(v as typeof category)}
      />
    </div>
  );
}
