import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OwnerStrip } from "@/components/OwnerStrip";
import { Wall } from "@/components/Wall";
import { currentUser, mayActOn } from "@/lib/auth";
import { getCommitment, listCommitmentsCached } from "@/lib/data";
import { shareLine } from "@/lib/format";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string; signin?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const c = await getCommitment(id);
  if (!c) return { title: "Not found" };
  const title = `${c.nickname}: ${c.commitment_text}`;
  const description = shareLine(c);
  const image = { url: `/api/og/${c.id}`, width: 1200, height: 630, alt: description };
  return {
    title,
    description,
    openGraph: { title, description, images: [image], type: "article" },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

// The share link: the public board, with this card highlighted in the middle.
export default async function Page({ params, searchParams }: Props) {
  const { id } = await params;
  const { new: isNew, signin } = await searchParams;
  const c = await getCommitment(id);
  if (!c) notFound();
  const [everyone, user, mine] = await Promise.all([listCommitmentsCached(), currentUser(), mayActOn(id)]);
  const fresh = mine && isNew === "1";

  return (
    <main>
      {mine && <OwnerStrip c={c} isNew={fresh} signedIn={Boolean(user)} signinFailed={signin === "failed"} blueprint={process.env.NEXT_PUBLIC_BLUEPRINT_URL || null} />}
      <Wall initial={[c, ...everyone.filter((x) => x.id !== c.id)]} focusId={c.id} isNew={fresh} />
    </main>
  );
}
