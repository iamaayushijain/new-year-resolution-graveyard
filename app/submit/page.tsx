import type { Metadata } from "next";
import { SubmitForm } from "@/components/SubmitForm";
import { currentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Add your goal" };

export default async function SubmitPage() {
  const user = await currentUser();
  return (
    <main className="c-page">
      <div className="dialog submit-card">
        <SubmitForm signedIn={Boolean(user)} defaultName={user?.name?.split(" ")[0] ?? ""} />
      </div>
    </main>
  );
}
