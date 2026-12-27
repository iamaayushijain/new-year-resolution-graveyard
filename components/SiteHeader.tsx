"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Account } from "./Account";

export function SiteHeader() {
  const path = usePathname();
  const cur = (p: string) => (path === p ? "page" : undefined);
  return (
    <header className="site-header">
      <Link href="/" className="wordmark hand">Resolution Graveyard</Link>
      <nav className="site-nav" aria-label="Main">
        <Link href="/wall" aria-current={cur("/wall")}>Board</Link>
        <Link href="/friends" aria-current={cur("/friends")}>Friends</Link>
        <Link href="/graveyard" aria-current={cur("/graveyard")}>Graveyard</Link>
        <Link href="/me" aria-current={cur("/me")}>Your goals</Link>
      </nav>
      <Account />
    </header>
  );
}
