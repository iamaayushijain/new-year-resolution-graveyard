import Link from "next/link";

export default function NotFound() {
  return (
    <main className="section">
      <h1 className="hand" style={{ fontWeight: 600 }}>That page isn&apos;t here</h1>
      <p>The link may be wrong, or the goal was removed.</p>
      <Link href="/" className="btn">Go to the board</Link>
    </main>
  );
}
