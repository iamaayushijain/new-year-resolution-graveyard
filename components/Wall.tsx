"use client";

import { ArrowDown } from "lucide-react";
import { usePathname } from "next/navigation";
import { useCallback } from "react";
import { colourFor } from "@/lib/format";
import type { Commitment, Me } from "@/lib/types";
import { Board } from "./Board";
import { CommitmentDetail } from "./CommitmentDetail";
import { Dialog } from "./Dialog";
import { Feed } from "./Feed";
import { Filters } from "./Filters";
import { HowItWorks } from "./HowItWorks";
import { GoogleButton } from "./GoogleButton";
import { useWall, WallProvider, type Scope } from "./WallProvider";

// Provider + dialogs, for any page that shows cards.
export function CardsProvider({
  initial,
  scope,
  initialMe,
  focusId,
  children,
}: {
  initial: Commitment[];
  scope?: Scope;
  initialMe?: Me;
  focusId?: string;
  children: React.ReactNode;
}) {
  return (
    <WallProvider initial={initial} scope={scope} initialMe={initialMe}>
      {children}
      <DetailDialog focusId={focusId} />
      <SignInDialog />
      <ErrorToast />
    </WallProvider>
  );
}

function scrollToSection(id: string) {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById(id)?.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
}

// focusId: the card this page was shared for. It sits highlighted in the
// middle, with everyone else's goals around it.
export function Wall({
  initial,
  focusId,
  isNew,
  children,
}: {
  initial: Commitment[];
  focusId?: string;
  isNew?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <CardsProvider initial={initial} focusId={focusId}>
      <Board focusId={focusId} isNew={isNew} />
      <div className="board-hint">
        <button type="button" className="btn btn-plain" onClick={() => scrollToSection("how")}>
          <ArrowDown size={18} aria-hidden /> Click here to scroll down
        </button>
      </div>
      <HowItWorks onContinue={() => scrollToSection("vote")} />
      <section className="section" id="vote" aria-labelledby="vote-h">
        <h2 id="vote-h" className="hand">Vote on any goal</h2>
        <p className="section-lede">
          Find a friend by name, or sort and pick a category. The board above rearranges to match.
        </p>
        <Filters />
        <Feed />
      </section>
      {children}
    </CardsProvider>
  );
}

function DetailDialog({ focusId }: { focusId?: string }) {
  const { all, openId, setOpenId, myVotes, vote } = useWall();
  const open = openId ? all.find((c) => c.id === openId) : undefined;
  const close = useCallback(() => setOpenId(null), [setOpenId]);
  const dead = open?.status === "dead";
  return (
    <Dialog open={Boolean(open)} onClose={close} label="Goal details" className={open ? (dead ? "dialog-grave" : colourFor(open.id)) : ""}>
      {open && <CommitmentDetail c={open} mine={myVotes[open.id]} onVote={(v) => vote(open.id, v)} showPageLink={open.id !== focusId} />}
    </Dialog>
  );
}

// Saving needs an account, so the private board follows you between devices.
function SignInDialog() {
  const { askSignIn, setAskSignIn, saveAfterSignIn } = useWall();
  const path = usePathname();
  const close = useCallback(() => setAskSignIn(null), [setAskSignIn]);
  return (
    <Dialog open={Boolean(askSignIn)} onClose={close} label="Sign in to save this goal">
      <h2 className="hand">Save this to your friends board</h2>
      <p>Your friends board is private: only you can see what&apos;s on it. Sign in and we&apos;ll add this goal.</p>
      <GoogleButton next={path} onStart={saveAfterSignIn} />
    </Dialog>
  );
}

function ErrorToast() {
  const { error } = useWall();
  return error ? <p className="toast" role="alert">{error}</p> : null;
}
