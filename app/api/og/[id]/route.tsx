import { ImageResponse } from "next/og";
import { getCommitment } from "@/lib/data";
import { colourFor, longDate, NOTE_HEX } from "@/lib/format";
import { believePct } from "@/lib/types";

export const revalidate = 300;

// Shantell Sans, fetched as TTF (the OG renderer can't read woff2).
async function loadFont(text: string): Promise<ArrayBuffer | null> {
  try {
    const css = await (
      await fetch(
        `https://fonts.googleapis.com/css2?family=Shantell+Sans:wght@600&text=${encodeURIComponent(text)}`,
        { next: { revalidate: 86400 } },
      )
    ).text();
    const src = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/)?.[1];
    if (!src) return null;
    return await (await fetch(src)).arrayBuffer();
  } catch {
    return null;
  }
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await getCommitment(id);
  if (!c) return new Response("Not found", { status: 404 });

  const pct = believePct(c);
  const total = c.believe_count + c.doubt_count;
  const dead = c.status === "dead";
  const bg = dead ? "#3d352d" : NOTE_HEX[colourFor(c.id)];
  const ink = dead ? "#ece5da" : "#23201c";
  const soft = dead ? "#b9afa2" : "#57504a";
  const date = longDate(c.deadline);
  const question =
    c.status === "dead"
      ? `Died ${c.death_date}. Cause of death: ${c.cause_of_death}`
      : c.status === "survived"
        ? `They did it.${pct === null ? "" : ` ${pct}% believed them.`}`
        : pct === null
          ? "No votes yet. Do you believe them?"
          : pct < 50
            ? `Only ${pct}% believe them. Do you?`
            : `${pct}% believe them. Do you?`;
  const font = await loadFont(`${c.nickname}${c.commitment_text}${date}${question}0123456789% bybetthey'll Vote now`);

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#8d6b4b", padding: 56 }}>
        <div
          style={{
            flex: 1, display: "flex", flexDirection: "column", background: bg, padding: "52px 56px",
            boxShadow: "0 18px 40px rgba(40,25,10,.4)", position: "relative", fontFamily: font ? "Hand" : undefined,
          }}
        >
          <div style={{ position: "absolute", top: 18, left: 524, width: 22, height: 22, borderRadius: 11, background: ink }} />
          <div style={{ fontSize: 30, color: soft }}>{dead ? `${c.nickname} bet they'd` : `${c.nickname} bet they'll`}</div>
          <div style={{ fontSize: c.commitment_text.length > 50 ? 56 : 72, color: ink, lineHeight: 1.1, marginTop: 8 }}>
            {c.commitment_text}
          </div>
          <div style={{ fontSize: 32, color: ink, marginTop: 14 }}>{`by ${date}`}</div>
          <div style={{ display: "flex", alignItems: "flex-end", marginTop: "auto", justifyContent: "space-between" }}>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: 34, color: ink, maxWidth: 700 }}>{question}</div>
              <div style={{ display: "flex", width: 640, height: 16, borderRadius: 8, overflow: "hidden", marginTop: 14, background: "rgba(35,32,28,.18)" }}>
                {pct !== null && <div style={{ width: `${pct}%`, background: "#5f9f3a" }} />}
                {pct !== null && <div style={{ width: `${100 - pct}%`, background: "#d9822b" }} />}
              </div>
              {total > 0 && <div style={{ fontSize: 24, color: soft, marginTop: 8 }}>{`${total} votes so far`}</div>}
            </div>
            <div style={{ display: "flex", background: "#f4ad60", border: "3px solid #23201c", padding: "14px 30px", fontSize: 32, color: "#23201c", borderRadius: 8 }}>
              {c.status === "alive" ? "Vote now" : "See the card"}
            </div>
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: font ? [{ name: "Hand", data: font, weight: 600, style: "normal" }] : undefined,
    },
  );
}
