import fs from "node:fs";
import path from "node:path";

// The one hand-made thing (a drawing, a photo, a scan of handwriting).
// Drop a single image into public/handmade/ and it shows up here.
// Until then this stays a clearly marked empty spot. Nothing is generated.
export function Handmade() {
  let file: string | undefined;
  try {
    file = fs
      .readdirSync(path.join(process.cwd(), "public", "handmade"))
      .find((f) => /\.(png|jpe?g|webp|gif|svg)$/i.test(f));
  } catch {
    file = undefined;
  }
  if (file) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="handmade-img" src={`/handmade/${file}`} alt="" />;
  }
  return (
    <div className="handmade-slot" data-placeholder="handmade">
      <div>
        <strong>Empty spot for your hand-made thing</strong>
        <br />
        Put one image in <code>public/handmade/</code> and it will appear here.
      </div>
    </div>
  );
}
