import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { weeklyJob } from "@/lib/jobs";
import { cronAllowed } from "../auth";

// Weekly check-in emails. Two send slots (Sunday evening, Monday morning);
// each person is in one slot, so they still get only one email a week.
export async function GET(req: NextRequest) {
  if (!cronAllowed(req)) return new NextResponse("Unauthorized", { status: 401 });
  const s = req.nextUrl.searchParams.get("slot");
  const slot = s === "sun" || s === "mon" ? s : "all";
  const result = await weeklyJob(slot);
  revalidatePath("/", "layout");
  return NextResponse.json({ slot, ...result });
}
