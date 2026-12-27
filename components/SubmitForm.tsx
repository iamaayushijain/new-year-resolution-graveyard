"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { submitCommitment, type SubmitState } from "@/app/actions";
import { CATEGORIES, type Category } from "@/lib/types";

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

// No account needed. Reminders are offered once the goal is up.
export function SubmitForm({
  signedIn,
  defaultName,
}: {
  signedIn: boolean;
  defaultName: string;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState<SubmitState | null, FormData>(submitCommitment, null);
  const [category, setCategory] = useState<Category | "">("");

  useEffect(() => {
    if (state?.ok) router.push(`/c/${state.commitment.id}?new=1`);
  }, [state, router]);

  const errors = state && !state.ok ? state.errors : {};

  return (
    <div className="form-stack">
      <h1 className="hand page-h1" style={{ fontSize: "2rem" }}>Add your goal</h1>

      <form action={action} className="form-stack" noValidate>
        <fieldset disabled={pending} className="form-stack plain-fieldset">
          <div className="field">
            <label htmlFor="nickname">Your name <span className="hint">(or any nickname)</span></label>
            <input id="nickname" name="nickname" maxLength={60} autoComplete="nickname" defaultValue={defaultName} required />
            {errors.nickname && <span className="field-error">{errors.nickname}</span>}
          </div>
          <div className="field">
            <label htmlFor="commitment_text">Your goal for 2027 <span className="hint">(one line)</span></label>
            <input id="commitment_text" name="commitment_text" maxLength={140} placeholder="Run a half marathon" required />
            {errors.commitment_text && <span className="field-error">{errors.commitment_text}</span>}
          </div>
          <div className="field">
            <label htmlFor="deadline">Deadline</label>
            <input id="deadline" name="deadline" type="date" min={todayISO()} max="2028-12-31" defaultValue="2027-12-31" required />
            <span className="hint">You&apos;ll get 7 check-ins, spread evenly between now and then.</span>
            {errors.deadline && <span className="field-error">{errors.deadline}</span>}
          </div>
          <div className="field">
            <label htmlFor="context">Anything people should know? <span className="hint">(optional)</span></label>
            <input id="context" name="context" maxLength={140} placeholder="Starting from zero" />
          </div>
          <div className="field">
            <span id="cat-label" style={{ fontWeight: 700, fontSize: ".95rem" }}>What kind of goal is it?</span>
            <input type="hidden" name="category" value={category} />
            <div className="cats" role="group" aria-labelledby="cat-label">
              {CATEGORIES.map((c) => (
                <button key={c} type="button" className="chip" aria-pressed={category === c} onClick={() => setCategory(c)}>
                  {c[0].toUpperCase() + c.slice(1)}
                </button>
              ))}
            </div>
            {errors.category && <span className="field-error">{errors.category}</span>}
          </div>
          {errors.form && <p className="field-error" role="alert">{errors.form}</p>}
          <button className="btn" style={{ minHeight: 54 }}>
            {pending || state?.ok ? "Putting it up…" : "Put it on the wall"}
          </button>
          <p className="hint" style={{ margin: 0 }}>
            You can&apos;t change it once it&apos;s up.
            {!signedIn && " No account needed. You can sign up for reminders after."}
          </p>
        </fieldset>
      </form>
    </div>
  );
}
