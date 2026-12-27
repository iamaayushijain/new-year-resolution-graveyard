import Link from "next/link";
import { Graves } from "@/components/Graves";
import { Handmade } from "@/components/Handmade";
import { Wall } from "@/components/Wall";
import { listCommitments } from "@/lib/data";

export const revalidate = 30;

export default async function Home() {
  const commitments = await listCommitments();
  return (
    <main>
      <Wall initial={commitments}>
        <Handmade />

        <div className="graveyard">
          <section className="section" aria-labelledby="grave-h">
            <h2 id="grave-h" className="hand">The graveyard</h2>
            <p className="section-lede">Goals from the wall that didn&apos;t make it: buried by their owners, or expired after more than 3 missed check-ins.</p>
            <Graves limit={10} />
            <p style={{ marginTop: 22 }}>
              <Link href="/graveyard" style={{ color: "var(--grave-text)" }}>See the whole graveyard</Link>
            </p>
          </section>
        </div>
      </Wall>
    </main>
  );
}
