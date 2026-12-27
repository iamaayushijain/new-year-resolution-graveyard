import type { Metadata } from "next";
import { Board } from "@/components/Board";
import { Feed } from "@/components/Feed";
import { GoogleButton } from "@/components/GoogleButton";
import { CardsProvider } from "@/components/Wall";
import { currentUser } from "@/lib/auth";
import { listFriendsBoard } from "@/lib/data";

export const metadata: Metadata = { title: "You and your friends", robots: { index: false } };

export default async function FriendsPage({ searchParams }: { searchParams: Promise<{ signin?: string }> }) {
  const [user, { signin }] = await Promise.all([currentUser(), searchParams]);
  if (!user) {
    return (
      <main className="c-page">
        <div className="bridge">
          <h1 className="hand page-h1" style={{ fontSize: "1.6rem" }}>You and your friends</h1>
          <p>A private board with your goals and the ones you&apos;ve saved. Only you can see it.</p>
          <GoogleButton next="/friends" failed={signin === "failed"} />
        </div>
      </main>
    );
  }
  const { cards, ...me } = await listFriendsBoard(user.id);
  return (
    <main>
      <CardsProvider initial={cards} scope="friends" initialMe={me}>
        <Board />
        <section className="section" aria-label="Your board as a list">
          <Feed />
        </section>
      </CardsProvider>
    </main>
  );
}
