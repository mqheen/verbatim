import { Archivo, Spline_Sans_Mono } from "next/font/google";
import "@/lab/lab.css";

// Archivo: a plain, slightly wide grotesque that reads like instrument labelling.
// Spline Sans Mono: a mono with real tabular figures, for the big numbers.
const sans = Archivo({ subsets: ["latin"], variable: "--lab-sans", axes: ["wdth"] });
const mono = Spline_Sans_Mono({ subsets: ["latin"], variable: "--lab-mono" });

export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className={`${sans.variable} ${mono.variable}`}>{children}</div>;
}
