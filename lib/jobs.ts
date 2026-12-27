import "server-only";
import { logEmail, markReminded, owners, remindersDue, runDaily } from "./data";
import { reminderEmail, sendEmail, survivedEmail } from "./email";

export async function dailyJob(now = new Date()) {
  const { survived, missUpdates, expired } = await runDaily(now);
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
  return { survived: survived.length, expired, missUpdates, survivedEmails: sent, reminders: await sendReminders(now) };
}

// At most one email per person per day, with every goal whose check-in just
// opened. A failed one isn't marked, so it's tried again tomorrow.
async function sendReminders(now: Date) {
  let sent = 0;
  for (const { owner, due } of await remindersDue(now)) {
    const m = reminderEmail(owner, due.map((d) => d.card), now);
    try {
      await sendEmail(owner.email, m);
      for (const d of due) await markReminded(d.card.id, d.number);
      await logEmail(owner.id, "reminder", null, m.subject);
      sent++;
    } catch (e) {
      console.error("reminder email failed", owner.id, e);
    }
  }
  return sent;
}
