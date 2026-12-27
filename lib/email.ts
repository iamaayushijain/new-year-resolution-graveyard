import "server-only";
import { format, parseISO } from "date-fns";
import { SITE_URL } from "./env";
import type { Owner } from "./data";
import { sign } from "./tokens";
import type { Commitment } from "./types";
import { CHECKINS, nextCheckin, opensAt, timeUntil, weeksSurvived } from "./checkins";

// Subject lines by check-in number. Missed check-ins override these.
const SUBJECTS: Record<number, string> = {
  1: "So... how's that commitment going?",
  2: "Check-in 2. Still alive?",
  3: "Be honest with us.",
  4: "Halfway there. Still standing?",
  5: "Most people quit by now. You haven't.",
  6: "Nearly there. Still going?",
  7: "Last check-in before your deadline.",
};

const numberOf = (c: Commitment, now: Date) => {
  const next = nextCheckin(c, now);
  return next.kind === "open" ? next.n : 0;
};

export function reminderSubject(cards: Commitment[], now = new Date()) {
  const final = cards
    .filter((c) => c.checkin_status === "missed_3")
    .sort((a, b) => b.believe_count - a.believe_count)[0];
  if (final) {
    const n = final.believe_count;
    return n === 1 ? "1 person believed in you." : `${n} people believed in you.`;
  }
  if (cards.some((c) => c.checkin_status === "missed_1" || c.checkin_status === "missed_2")) {
    return "You missed your last check-in. Still alive?";
  }
  return SUBJECTS[Math.max(...cards.map((c) => numberOf(c, now)))] ?? "Still alive?";
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);

// The links work until this check-in closes, however far off that is.
const link = (c: Commitment, action: "alive" | "dead", now: Date) => {
  const closes = opensAt(c, numberOf(c, now) + 1).getTime();
  const days = Math.max(1, (closes - now.getTime()) / 86_400_000);
  return `${SITE_URL}/checkin/${c.id}?action=${action}&t=${sign("checkin", c.id, days)}`;
};

function progress(c: Commitment, now: Date) {
  const next = nextCheckin(c, now);
  return next.kind === "open" ? `Check-in ${next.n} of ${CHECKINS}. You have ${timeUntil(next.until, now)} to answer.` : "";
}

function since(c: Commitment, now: Date) {
  const weeks = weeksSurvived(c, now);
  const date = format(parseISO(c.created_at), "MMMM do");
  if (weeks === 0) return `${date} (this week)`;
  return `${date} (${weeks} ${weeks === 1 ? "week" : "weeks"} ago)`;
}

const people = (n: number) => (n === 1 ? "1 person" : `${n} people`);

function button(href: string, label: string, primary: boolean) {
  return `<a href="${href}" style="display:inline-block;padding:12px 18px;margin:4px 8px 4px 0;border:2px solid #23201c;border-radius:6px;font-weight:700;text-decoration:none;color:#23201c;background:${primary ? "#a9d873" : "#ffffff"}">${label}</a>`;
}

function cardBlock(c: Commitment, now: Date) {
  const sharp = c.checkin_status === "missed_3";
  const lines = [
    `<p style="margin:0 0 4px"><strong>Your commitment:</strong> ${esc(c.commitment_text)}</p>`,
    `<p style="margin:0 0 4px"><strong>On the wall since:</strong> ${since(c, now)}</p>`,
    `<p style="margin:0 0 4px">${progress(c, now)}</p>`,
    `<p style="margin:0 0 14px"><strong>${people(c.believe_count)} believe in you. ${people(c.doubt_count)} doubt you.</strong></p>`,
    sharp
      ? `<p style="margin:0 0 14px">Your commitment is still on the wall. People can see it. If it's dead, give it a proper funeral. If it's alive, tell us.</p>`
      : `<p style="margin:0 0 14px">How's it going?</p>`,
    button(link(c, "alive", now), sharp ? "Still going" : "Still going strong", true),
    button(link(c, "dead", now), sharp ? "Send to graveyard" : "I broke it, send it to the graveyard", false),
  ];
  return `<div style="background:#efe58c;border-radius:4px;padding:20px 20px 16px;margin:0 0 16px">${lines.join("")}</div>`;
}

function cardText(c: Commitment, now: Date) {
  return [
    `Your commitment: ${c.commitment_text}`,
    `On the wall since: ${since(c, now)}`,
    progress(c, now),
    `${people(c.believe_count)} believe in you. ${people(c.doubt_count)} doubt you.`,
    c.checkin_status === "missed_3"
      ? "Your commitment is still on the wall. People can see it. If it's dead, give it a proper funeral. If it's alive, tell us."
      : "How's it going?",
    `Still going: ${link(c, "alive", now)}`,
    `Send to graveyard: ${link(c, "dead", now)}`,
  ].join("\n");
}

function shell(inner: string, owner: Owner) {
  const unsub = `${SITE_URL}/unsubscribe?u=${encodeURIComponent(owner.id)}&t=${sign("unsub", owner.id, 120)}`;
  return {
    unsub,
    html: `<!doctype html><html><body style="margin:0;background:#8d6b4b;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#23201c;font-size:16px;line-height:1.45">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:8px;padding:24px">
${inner}
<p style="margin:20px 0 0;font-size:13px;color:#57504a"><a href="${unsub}" style="color:#57504a">Stop checking in (your card stays on the wall)</a></p>
</div></body></html>`,
  };
}

export function reminderEmail(owner: Owner, cards: Commitment[], now = new Date()) {
  const subject = reminderSubject(cards, now);
  const hi = owner.name ? `<p style="margin:0 0 16px">${esc(owner.name.split(" ")[0])},</p>` : "";
  const { html, unsub } = shell(hi + cards.map((c) => cardBlock(c, now)).join(""), owner);
  const text = cards.map((c) => cardText(c, now)).join("\n\n") + `\n\nStop checking in (your card stays on the wall): ${unsub}`;
  return { subject, html, text, unsub };
}

export function survivedEmail(owner: Owner, c: Commitment) {
  const subject = "You did it.";
  const body = `<p style="margin:0 0 12px"><strong>${esc(c.commitment_text)}</strong></p>
<p style="margin:0 0 12px">You did it. ${people(c.believe_count)} believed in you and they were right. Your commitment survived.</p>
<p style="margin:0">${button(`${SITE_URL}/c/${c.id}`, "See your card", true)}</p>`;
  const { html, unsub } = shell(body, owner);
  const text = `${c.commitment_text}\n\nYou did it. ${people(c.believe_count)} believed in you and they were right. Your commitment survived.\n\n${SITE_URL}/c/${c.id}`;
  return { subject, html, text, unsub };
}

// Throws without a key, so an email that never went out is never logged as sent.
export async function sendEmail(to: string, m: { subject: string; html: string; text: string; unsub: string }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("RESEND_API_KEY is not set; not sending.");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM ?? "Resolution Graveyard <checkin@example.com>",
      to: [to],
      subject: m.subject,
      html: m.html,
      text: m.text,
      headers: { "List-Unsubscribe": `<${m.unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}
