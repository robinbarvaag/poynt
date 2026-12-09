import { redirect } from "next/navigation";

export default function SettingsPage() {
  redirect("/on-poynt/innstillinger/medlemskap");
}

// Per-bruker-side bak innlogging: navigasjonen får blokkere på serveren.
export const instant = false;
