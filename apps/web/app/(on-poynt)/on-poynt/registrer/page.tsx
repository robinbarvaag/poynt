import { redirect } from "next/navigation";

// Gratis selvbetjent registrering er fjernet — On Poynt krever medlemskap.
// Eventuelle gamle lenker til /registrer sendes til medlemskapssøknaden.
export default function RegistrerPage() {
  redirect("/bli-medlem");
}

// Per-bruker-side bak innlogging: navigasjonen får blokkere på serveren.
export const instant = false;
