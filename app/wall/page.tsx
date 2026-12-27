import type { Metadata } from "next";
import { Wall } from "@/components/Wall";
import { listCommitments } from "@/lib/data";

export const revalidate = 30;
export const metadata: Metadata = { title: "The board" };

export default async function WallPage() {
  const commitments = await listCommitments();
  return (
    <main>
      <Wall initial={commitments} />
    </main>
  );
}
