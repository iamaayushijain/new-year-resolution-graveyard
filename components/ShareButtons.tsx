"use client";

import { Check, Link2, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { shareLine } from "@/lib/format";
import type { Commitment } from "@/lib/types";

// The link opens the board with this card highlighted in the middle.
export function ShareButtons({ c }: { c: Commitment }) {
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(Boolean(navigator.share)), []);

  const url = () => `${window.location.origin}/c/${c.id}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url());
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      window.prompt("Copy this link", url()); // clipboard blocked
    }
  };

  const share = () => {
    // Rejects when they close the share sheet, which is fine.
    navigator.share({ title: "Do you believe them?", text: shareLine(c), url: url() }).catch(() => {});
  };

  return (
    <>
      <button type="button" className="btn btn-plain btn-small" onClick={copy}>
        {copied ? <Check size={16} aria-hidden /> : <Link2 size={16} aria-hidden />}
        {copied ? "Link copied" : "Copy link"}
      </button>
      {canShare && (
        <button type="button" className="btn btn-plain btn-small" onClick={share}>
          <Share2 size={16} aria-hidden /> Share
        </button>
      )}
    </>
  );
}
