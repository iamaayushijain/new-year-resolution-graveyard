import { ArrowDown } from "lucide-react";

const STEPS = [
  { colour: "c-yellow", title: "1. Add your goal", text: "Write it down and pick a deadline." },
  { colour: "c-blue", title: "2. Share the link", text: "Post it on Instagram, so friends can see your goal and add theirs." },
  { colour: "c-orange", title: "3. Bet on people", text: "Vote on whether each person will actually do it." },
  {
    colour: "c-green",
    title: "4. Check in 7 times",
    text: "Open “Your goals” to see when each one is due. Miss more than 3 and your goal expires.",
  },
  { colour: "note-grave", title: "5. Or bury it", text: "Broke it or didn't finish? Move it to the graveyard yourself." },
];

export function HowItWorks({ onContinue }: { onContinue: () => void }) {
  return (
    <section className="section how" id="how" aria-labelledby="how-h">
      <h2 id="how-h" className="hand">How it works</h2>
      <p className="section-lede">Put your 2027 goal on the board and let your friends bet on it.</p>
      <ol className="how-steps">
        {STEPS.map((s) => (
          <li key={s.title} className={s.colour}>
            <h3 className="hand">{s.title}</h3>
            <p>{s.text}</p>
          </li>
        ))}
      </ol>
      <button type="button" className="btn" onClick={onContinue}>
        <ArrowDown size={18} aria-hidden /> See everyone&apos;s goals
      </button>
    </section>
  );
}
