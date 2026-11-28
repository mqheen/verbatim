import type { Metadata } from "next";
import { Archivo, Spline_Sans_Mono } from "next/font/google";
import "./globals.css";

// Fonts are downloaded at build time and served from this app, so visitors
// never request Google Fonts directly.
// Archivo (variable width) for everything, set wide for headings. Spline Sans
// Mono for labels, numbers and readouts: its figures are truly tabular.
const archivo = Archivo({ subsets: ["latin"], variable: "--font-archivo", axes: ["wdth"] });
const splineMono = Spline_Sans_Mono({ subsets: ["latin"], variable: "--font-spline-mono" });

export const metadata: Metadata = {
  title: { default: "Verbatim", template: "%s · Verbatim" },
  description: "Check documents against a checklist. Every answer is backed by a quote the app found in the document.",
};

// Applies the saved theme before the first paint, so there is no flash of the
// wrong theme. Storage can be blocked, hence the try/catch.
const themeScript = `(function(){try{var t=localStorage.getItem("verbatim-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${archivo.variable} ${splineMono.variable} h-full`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
