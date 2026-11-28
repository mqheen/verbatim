import type { Metadata } from "next";
import { LabB } from "@/lab/LabB";

export const metadata: Metadata = { title: "Lab B: Instrument" };
export default function Page() {
  return <LabB />;
}
