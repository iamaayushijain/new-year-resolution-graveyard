"use client";

import { Flag } from "lucide-react";
import { useState } from "react";
import { reportAction } from "@/app/actions";
import { useWall } from "./WallProvider";

// Two taps, so nobody reports a goal by accident.
export function ReportButton({ id }: { id: string }) {
  const { isMine } = useWall();
  const [step, setStep] = useState<"idle" | "sure" | "busy" | "done" | "failed">("idle");
  if (isMine(id)) return null;

  const press = async () => {
    if (step !== "sure") return setStep("sure");
    setStep("busy");
    try {
      await reportAction(id);
      setStep("done");
    } catch {
      setStep("failed");
    }
  };

  const label = {
    idle: "Report",
    sure: "Tap again to report as abusive or spam",
    busy: "Reporting…",
    done: "Reported. Thank you.",
    failed: "That didn't send. Try again",
  }[step];
  return (
    <button type="button" className="report" onClick={press} disabled={step === "busy" || step === "done"}>
      <Flag size={14} aria-hidden /> <span aria-live="polite">{label}</span>
    </button>
  );
}
