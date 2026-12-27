import Link from "next/link";
import { CHECKINS, nextCheckin } from "@/lib/checkins";
import type { Commitment } from "@/lib/types";
import { GoogleButton } from "./GoogleButton";
import { ShareButtons } from "./ShareButtons";

// Shown to the owner above the board on their own card's link.
// Without an account it also offers reminders, which need an email.
export function OwnerStrip({
  c,
  isNew,
  signedIn,
  signinFailed,
  blueprint,
}: {
  c: Commitment;
  isNew: boolean;
  signedIn: boolean;
  signinFailed: boolean;
  blueprint: string | null;
}) {
  const next = nextCheckin(c);
  return (
    <section className="owner-strip" aria-label="Your card">
      <div role={isNew ? "status" : undefined}>
        <h2 className="hand">{isNew ? "It's on the wall" : "This is your card"}</h2>
        <p>
          {isNew
            ? `Send the link to people you know so they can vote.${signedIn ? " We'll email you at each of your 7 check-ins to ask if it's still alive." : ""}`
            : "Anyone with the link sees it highlighted, with everyone else's goals around it."}
        </p>
      </div>
      <div className="dialog-links">
        <ShareButtons c={c} />
        {c.status === "alive" && !isNew && (
          <>
            {next.kind === "open" && (
              <Link href={`/checkin/${c.id}?action=alive`} className="btn btn-small">Check in ({next.n} of {CHECKINS})</Link>
            )}
            <Link href={`/checkin/${c.id}?action=dead`} className="btn btn-plain btn-small">Send it to the graveyard</Link>
          </>
        )}
        {isNew && blueprint && <a href={blueprint} className="btn btn-small">Build my 2027 Blueprint</a>}
      </div>
      {!signedIn && c.status === "alive" && (
        <div className="reminder">
          <p>
            <strong>Want reminders?</strong> Sign in and we&apos;ll email you when each of your 7 check-ins opens. Without it, you
            can only check in from this browser.
          </p>
          <GoogleButton next={`/c/${c.id}`} failed={signinFailed} />
        </div>
      )}
    </section>
  );
}
