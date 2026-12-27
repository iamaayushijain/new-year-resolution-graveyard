import type { Metadata } from "next";
import { Graves } from "@/components/Graves";
import { CardsProvider } from "@/components/Wall";
import { listCommitments } from "@/lib/data";

export const revalidate = 30;
export const metadata: Metadata = {
  title: "The graveyard",
  description: "Goals for 2027 that didn't make it, buried by the people who made them.",
};

export default async function GraveyardPage() {
  const commitments = await listCommitments();
  return (
    <main className="graveyard" style={{ minHeight: "calc(100svh - var(--header-h))" }}>
      <CardsProvider initial={commitments}>
        <section className="section" aria-labelledby="grave-h">
          <h1 id="grave-h" className="hand page-h1">The graveyard</h1>
          <p className="section-lede">
            Goals from the wall that didn&apos;t make it. Only the person who made a goal can bury it.
          </p>
          <Graves />
        </section>
      </CardsProvider>
    </main>
  );
}
