import type { Metadata } from "next";
import { LabA } from "@/lab/LabA";

export const metadata: Metadata = { title: "Lab A: Evidence board" };
export default function Page() {
  return <LabA />;
}
