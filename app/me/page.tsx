import type { Metadata } from "next";
import Link from "next/link";
import { CardsProvider } from "@/components/Wall";
import { GoogleButton } from "@/components/GoogleButton";
import { MyCards } from "@/components/MyCards";
import { currentUser, visitorId } from "@/lib/auth";
import { listMine, listVisitorCards } from "@/lib/data";

export const metadata: Metadata = { title: "Your goals", robots: { index: false } };

export default async function MePage({ searchParams }: { searchParams: Promise<{ signin?: string }> }) {
  const [user, vid, { signin }] = await Promise.all([currentUser(), visitorId(), searchParams]);
  const mine = user ? await listMine(user.id) : vid ? await listVisitorCards(vid) : [];
  return (
    <main className="section">
      <div className="me-head">
        <h1 className="hand page-h1">Your goals</h1>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link href="/submit" className="btn btn-small">Add another goal</Link>
          {user && (
            <form action="/auth/signout" method="post">
              <button className="btn btn-plain btn-small">Sign out</button>
            </form>
          )}
        </div>
      </div>
      {user ? (
        <p className="section-lede">Signed in as {user.email}. Each goal gets 7 check-ins, spread evenly up to its deadline.</p>
      ) : (
        <div className="gate" style={{ maxWidth: 520, marginBottom: 28 }}>
          <p>
            {mine.length > 0
              ? "These goals are only linked to this browser. Sign in to keep them on your account and get an email when it's time to check in."
              : "Signed up before? Sign in to see your goals. You don't need an account to add one."}
          </p>
          <GoogleButton next="/me" failed={signin === "failed"} />
        </div>
      )}
      <CardsProvider initial={mine} scope="list">
        <MyCards />
      </CardsProvider>
    </main>
  );
}
