"use client";

import { useEffect, useState } from "react";
import { retentionText } from "@/lib/retention";

// The number of days this copy of the site keeps uploaded PDFs, read from the server's setting.
export function RetentionDays() {
  const [days, setDays] = useState<number | null>(null);
  useEffect(() => {
    let off = false;
    fetch("/api/config")
      .then((r) => r.json())
      .then((c) => {
        if (!off && typeof c.retentionDays === "number") setDays(c.retentionDays);
      })
      .catch(() => {});
    return () => {
      off = true;
    };
  }, []);
  return <strong>{days === null ? "a set number of days (30 unless the site owner changed it)" : retentionText(days)}</strong>;
}
