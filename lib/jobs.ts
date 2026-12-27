import "server-only";
import { lastEmailAt, logEmail, owners, runDaily, weeklyBatches } from "./data";
import { sendEmail, survivedEmail, weeklyEmail } from "./email";

export async function dailyJob(now = new Date()) {
  const { survived, missUpdates } = await runDaily(now);
  const people = await owners([...new Set(survived.flatMap((r) => r.user_id ?? []))]);
  let sent = 0;
  for (const r of survived) {
    const owner = r.user_id ? people.get(r.user_id) : undefined; // no account, no email
    if (!owner?.email) continue;
    const m = survivedEmail(owner, r);
    try {
      await sendEmail(owner.email, m);
      await logEmail(owner.id, "survived", null, m.subject);
      sent++;
    } catch (e) {
      console.error("survived email failed", owner.id, e);
    }
  }
  return { survived: survived.length, missUpdates, survivedEmails: sent };
}

// One email per person per week, all their alive cards in it.
export async function weeklyJob(slot: "sun" | "mon" | "all", now = new Date(), force = false) {
  await runDaily(now); // make sure missed-check-in state is fresh first
  const batches = await weeklyBatches(slot);
  let sent = 0;
  let skipped = 0;
  for (const { owner, cards } of batches) {
    const last = await lastEmailAt(owner.id, "weekly");
    if (!force && last && now.getTime() - last.getTime() < 6 * 86_400_000) {
      skipped++;
      continue;
    }
    if (!owner.email) continue;
    const m = weeklyEmail(owner, cards, now);
    try {
      await sendEmail(owner.email, m);
      await logEmail(owner.id, "weekly", slot, m.subject);
      sent++;
    } catch (e) {
      console.error("weekly email failed", owner.id, e);
    }
  }
  return { people: batches.length, sent, skipped };
}
