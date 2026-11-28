import { Albert_Sans, Caveat } from "next/font/google";
import "@/lab/lab.css";

// Albert Sans: a clean, slightly geometric sans that stays out of the way.
// Caveat: a quick handwriting face, used only for the reviewer's notes.
const sans = Albert_Sans({ subsets: ["latin"], variable: "--lab-sans" });
const hand = Caveat({ subsets: ["latin"], variable: "--lab-hand", weight: ["500", "700"] });

export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className={`${sans.variable} ${hand.variable}`}>{children}</div>;
}
