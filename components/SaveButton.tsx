"use client";

import { Bookmark } from "lucide-react";
import { useWall } from "./WallProvider";

// Your own cards are always on your friends board, so they have no save button.

export function SaveIcon({ id }: { id: string }) {
  const { isMine, isSaved, toggleSave } = useWall();
  if (isMine(id)) return null;
  return (
    <button
      type="button"
      className="save-icon"
      aria-label="On your friends board"
      aria-pressed={isSaved(id)}
      title={isSaved(id) ? "Take off your friends board" : "Save to your friends board"}
      onClick={() => toggleSave(id)}
    >
      <Bookmark size={19} strokeWidth={2.2} aria-hidden />
    </button>
  );
}

export function SaveButton({ id }: { id: string }) {
  const { isMine, isSaved, toggleSave } = useWall();
  if (isMine(id)) return null;
  const on = isSaved(id);
  return (
    <button type="button" className="btn btn-plain btn-small" aria-pressed={on} onClick={() => toggleSave(id)}>
      <Bookmark size={16} aria-hidden /> {on ? "Saved to friends" : "Save to friends"}
    </button>
  );
}
