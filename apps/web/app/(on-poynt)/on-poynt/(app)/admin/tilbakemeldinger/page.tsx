import { createServerCaller } from "@/lib/on-poynt/trpc-server";
import { redirect } from "next/navigation";
import { AdminFeedbackClient } from "./admin-feedback-client";

export default async function AdminFeedbackPage() {
  const trpc = await createServerCaller();

  let items: Awaited<ReturnType<typeof trpc.feedback.listAll>>;
  try {
    // adminProcedure kaster FORBIDDEN for ikke-admin.
    items = await trpc.feedback.listAll();
  } catch {
    redirect("/on-poynt/oversikt");
  }

  return <AdminFeedbackClient initial={items} />;
}

// Per-bruker-side bak innlogging: navigasjonen får blokkere på serveren.
export const instant = false;
