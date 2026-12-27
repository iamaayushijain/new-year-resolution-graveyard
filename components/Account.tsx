"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/browser";

export const ACCOUNT_CHANGED = "account-changed";

// Shows who's signed in. The session is shared by every tab, so when you come
// back to a tab this checks it again and updates the page if you signed in or
// out somewhere else.
export function Account() {
  const router = useRouter();
  const [name, setName] = useState<string | null | undefined>(undefined); // undefined: not known yet
  const known = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    const check = async () => {
      if (document.visibilityState === "hidden") return;
      const { data } = await supabaseBrowser().auth.getSession();
      if (!live) return;
      const user = data.session?.user;
      const id = user?.id ?? null;
      if (known.current === id) return;
      const changed = known.current !== undefined;
      known.current = id;
      const meta = user?.user_metadata ?? {};
      setName(user ? String(meta.full_name || meta.name || user.email || "You").split(/[ @]/)[0] : null);
      if (changed) {
        router.refresh();
        window.dispatchEvent(new Event(ACCOUNT_CHANGED));
      }
    };
    check();
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      live = false;
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [router]);

  if (name === undefined) return null;
  return (
    <Link href="/me" className="account" aria-label={name ? `Signed in as ${name}. Your goals and sign out` : undefined}>
      {name ? (
        <>
          <span className="account-dot" aria-hidden>{name[0].toUpperCase()}</span>
          <span className="account-name">{name}</span>
        </>
      ) : (
        "Sign in"
      )}
    </Link>
  );
}
