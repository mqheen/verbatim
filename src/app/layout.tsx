import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Verbatim",
  description: "Check documents against a checklist, with every answer backed by a verified quote",
};

// Uses the system font stack (see globals.css), so builds never need to
// download fonts.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
