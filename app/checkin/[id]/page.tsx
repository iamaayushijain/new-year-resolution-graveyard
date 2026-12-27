import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckinFlow } from "@/components/CheckinFlow";
import { mayActOn } from "@/lib/auth";
import { getCommitment, listCheckins } from "@/lib/data";

export const metadata: Metadata = { title: "Check in", robots: { index: false } };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ action?: string; t?: string }> };

// Landing page for the two buttons in the check-in email. Works from the email
// link without logging in (signed token), or when signed in as the owner.
export default async function CheckinPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { action, t } = await searchParams;
  const c = await getCommitment(id);
  if (!c) notFound();
  const allowed = await mayActOn(id, t);

  return (
    <main className={`c-page${action === "dead" ? " c-page-dead" : ""}`}>
      <div style={{ width: "min(560px, 100%)" }}>
        {!allowed ? (
          <div className="bridge">
            <h1 className="hand page-h1" style={{ fontSize: "1.6rem" }}>This link isn&apos;t working</h1>
            <p>It may have expired, or it belongs to someone else. Sign in as the card&apos;s owner to check in.</p>
            <Link href="/me" className="btn btn-small">Sign in</Link>
          </div>
        ) : c.status !== "alive" && !(c.status === "dead" && action === "dead") ? (
          <div className="bridge">
            <h1 className="hand page-h1" style={{ fontSize: "1.6rem" }}>
              {c.status === "dead" ? "This one's already buried" : "This one survived"}
            </h1>
            <p>There&apos;s nothing left to check in on.</p>
            <Link href={`/c/${c.id}`} className="btn btn-small">See the card</Link>
          </div>
        ) : (
          <CheckinFlow c={c} checkins={await listCheckins(id)} action={action === "dead" ? "dead" : "alive"} token={t ?? null} />
        )}
      </div>
    </main>
  );
}
