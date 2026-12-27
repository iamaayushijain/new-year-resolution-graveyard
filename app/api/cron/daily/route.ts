import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { dailyJob } from "@/lib/jobs";
import { cronAllowed } from "../auth";

// Daily: missed-check-in badges, survived cards, and reminders for check-ins that opened.
export async function GET(req: NextRequest) {
  if (!cronAllowed(req)) return new NextResponse("Unauthorized", { status: 401 });
  const result = await dailyJob();
  revalidatePath("/", "layout");
  return NextResponse.json(result);
}
