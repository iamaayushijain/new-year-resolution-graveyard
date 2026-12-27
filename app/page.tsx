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
        <section className="section about" aria-labelledby="about-h">
          <div>
            {/* Placeholder copy built from your description. Swap in your own words. */}
            <h2 id="about-h" className="hand">What this is</h2>
            <p>
              A big board of everyone&apos;s goals for 2027. Move around it, open any goal, and say
              whether you think they&apos;ll actually do it.
            </p>
            <p>
              Put yours up, no account needed. You get 7 check-ins between now and your
              deadline to say it&apos;s still alive. Sign in if you&apos;d like a reminder for each. If it isn&apos;t, you bury it yourself.
            </p>
          </div>
          <Handmade />
        </section>

        <div className="graveyard">
          <section className="section" aria-labelledby="grave-h">
            <h2 id="grave-h" className="hand">The graveyard</h2>
            <p className="section-lede">Goals from the wall that didn&apos;t make it, buried by the people who made them.</p>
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
