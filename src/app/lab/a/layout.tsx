import { Familjen_Grotesk, Martian_Mono } from "next/font/google";
import "@/lab/lab.css";

// Familjen Grotesk: a Swedish grotesk with slightly odd, human letterforms.
// Martian Mono: a wide, sturdy monospace for case numbers and data.
const sans = Familjen_Grotesk({ subsets: ["latin"], variable: "--lab-sans" });
const mono = Martian_Mono({ subsets: ["latin"], variable: "--lab-mono", weight: ["400", "600"] });

export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className={`${sans.variable} ${mono.variable}`}>{children}</div>;
}
