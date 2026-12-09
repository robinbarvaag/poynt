import { redirect } from "next/navigation";

// Kurs-lista er slått sammen i Læring-huben. Detalj-sidene bor fortsatt på
// /on-poynt/kurs/[slug].
export default function KursPage() {
  redirect("/on-poynt/laering?type=kurs");
}

// Per-bruker-side bak innlogging: navigasjonen får blokkere på serveren.
export const instant = false;
