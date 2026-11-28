"use client";

import { useCallback, useEffect, useState } from "react";
import { KEYS, readString, writeString } from "@/lib/storage";

// First-time tips. The cell hint shows until the user clicks a cell or closes
// it, and stays dismissed (when storage works). "Show tips again" resets it.
export function useTips() {
  const [dismissed, setDismissed] = useState(true); // hidden until we know

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading a browser-only value after mount
    setDismissed(readString(KEYS.hintDismissed) === "1");
  }, []);

  const dismiss = useCallback(() => {
    setDismissed(true);
    writeString(KEYS.hintDismissed, "1");
  }, []);

  const reset = useCallback(() => {
    setDismissed(false);
    writeString(KEYS.hintDismissed, null);
  }, []);

  return { showCellHint: !dismissed, dismiss, reset };
}

export type Tips = ReturnType<typeof useTips>;
