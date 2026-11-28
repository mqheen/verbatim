"use client";

import { useState } from "react";
import { readString, writeString } from "@/lib/storage";
import type { StatusFilter } from "@/lib/summary";
import type { Density, ResultsView } from "./FilterBar";

const DENSITY_KEY = "verbatim-density";

// How the results are being looked at: the state filter, the search, the view
// and the row density. Lives above the results so the command palette can change
// it too. Only the density is remembered between visits.
export function useResultsPrefs() {
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [view, setView] = useState<ResultsView>("ledger");
  const [density, setDensityState] = useState<Density>(() => (readString(DENSITY_KEY) === "compact" ? "compact" : "comfortable"));
  const setDensity = (d: Density) => {
    setDensityState(d);
    writeString(DENSITY_KEY, d);
  };
  return { filter, setFilter, query, setQuery, view, setView, density, setDensity };
}

export type ResultsPrefs = ReturnType<typeof useResultsPrefs>;
