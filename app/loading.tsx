// Skeleton board while the goals load.
export default function Loading() {
  const cells = Array.from({ length: 12 });
  return (
    <main aria-busy="true" aria-label="Loading the board">
      <div className="board" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))", gap: 40, padding: 48, alignContent: "start" }}>
        {cells.map((_, i) => (
          <div key={i} className="skel" style={{ height: 180 + ((i * 37) % 70), animationDelay: `${i * 60}ms` }} />
        ))}
      </div>
    </main>
  );
}
