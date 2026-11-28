"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { buildHighlights } from "@/lib/highlights";
import { STATUS_LABELS } from "@/lib/display";
import type { ChecklistItem, DocumentReview, VerifiedAnswer } from "@/lib/types";
import fixture from "./fixture.json";

// Shared by the three design prototypes: the sample contract, reviewed by the
// mock model (see scripts/make-lab-fixture.ts), and the selection state.
export interface LabData {
  file: string;
  items: ChecklistItem[];
  review: DocumentReview;
  pages: string[];
}
const DATA = fixture as unknown as LabData;

export function useLab(initialDark = false) {
  const [review, setReview] = useState(DATA.review);
  const [pages, setPages] = useState(DATA.pages);
  const [pdf, setPdf] = useState<File | undefined>();
  const firstFound = DATA.items.find((i) => review.answers.find((a) => a.itemId === i.id)?.status === "found")?.id ?? DATA.items[0].id;
  const [selected, setSelected] = useState<string>(firstFound);
  const [nonce, setNonce] = useState(0);
  const [dark, setDark] = useState(initialDark);

  useEffect(() => {
    let off = false;
    fetch(`/api/samples/${DATA.file}`)
      .then((r) => r.blob())
      .then((b) => {
        if (!off) setPdf(new File([b], DATA.file, { type: "application/pdf" }));
      })
      .catch(() => {});
    return () => {
      off = true;
    };
  }, []);

  const set = useMemo(() => buildHighlights(review, DATA.items, pages), [review, pages]);
  const labels = useMemo(() => Object.fromEntries(DATA.items.map((i) => [i.id, i.question])), []);
  const answerOf = useCallback((id: string): VerifiedAnswer | undefined => review.answers.find((a) => a.itemId === id), [review]);
  const select = useCallback((id: string) => {
    setSelected(id);
    setNonce((n) => n + 1);
  }, []);
  const counts = useMemo(() => {
    const c = { found: 0, not_found: 0, unsupported: 0 };
    for (const a of review.answers) c[a.status]++;
    return c;
  }, [review]);

  return { items: DATA.items, fileName: DATA.file, review, setReview, pages, setPages, pdf, set, labels, answerOf, selected, select, nonce, dark, setDark, counts };
}

export const STATUS_WORD: Record<string, string> = { found: "Verified", not_found: STATUS_LABELS.not_found, unsupported: "Thrown out" };
