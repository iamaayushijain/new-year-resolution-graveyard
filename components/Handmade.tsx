import fs from "node:fs";
import path from "node:path";

// The one hand-made thing (a drawing, a photo, a scan of handwriting).
// Drop a single image into public/handmade/ and it shows up here.
// Until then nothing shows. Nothing is generated.
export function Handmade() {
  let file: string | undefined;
  try {
    file = fs
      .readdirSync(path.join(process.cwd(), "public", "handmade"))
      .find((f) => /\.(png|jpe?g|webp|gif|svg)$/i.test(f));
  } catch {
    file = undefined;
  }
  if (!file) return null;
  return (
    <section className="section">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="handmade-img" src={`/handmade/${file}`} alt="" />
    </section>
  );
}
