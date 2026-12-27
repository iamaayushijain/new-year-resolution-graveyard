import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

// Signed links for emails, so "Still going" / "Send to graveyard" /
// "Stop checking in" work without logging in again.
// Format: base64url(payload).base64url(hmac)

function secret() {
  const s = process.env.CHECKIN_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error("CHECKIN_SECRET must be set in production");
  }
  return "local-dev-only-secret";
}

// A stable id for an internet address that can't be turned back into it.
export function hashConnection(address: string) {
  return createHmac("sha256", secret()).update(`connection:${address}`).digest("base64url");
}

const b64 = (s: string | Buffer) => Buffer.from(s).toString("base64url");

export function sign(kind: "checkin" | "unsub", subject: string, days = 21) {
  const payload = b64(JSON.stringify({ k: kind, s: subject, e: Date.now() + days * 86_400_000 }));
  const mac = createHmac("sha256", secret()).update(payload).digest("base64url");
  return `${payload}.${mac}`;
}

export function verify(token: string | undefined | null, kind: "checkin" | "unsub", subject: string) {
  if (!token) return false;
  const [payload, mac] = token.split(".");
  if (!payload || !mac) return false;
  const expected = createHmac("sha256", secret()).update(payload).digest();
  const given = Buffer.from(mac, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return false;
  try {
    const p = JSON.parse(Buffer.from(payload, "base64url").toString());
    return p.k === kind && p.s === subject && typeof p.e === "number" && p.e > Date.now();
  } catch {
    return false;
  }
}
