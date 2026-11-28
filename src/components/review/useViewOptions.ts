"use client";

import { useState } from "react";

// The optional parts of the screen. Everything here is off by default, so the
// first screen after a review stays small. They are switched on from the More
// menu, the command palette or a shortcut, and nothing is removed: each one is
// the same feature as before, just not shown until asked for.
export function useViewOptions() {
  const [searchOpen, setSearchOpen] = useState(false);
  const [showTimings, setShowTimings] = useState(false);
  const [minimap, setMinimap] = useState(false);
  const [zoomControls, setZoomControls] = useState(false);
  const [loupe, setLoupe] = useState(false);
  const [notes, setNotes] = useState(false);
  const [textView, setTextView] = useState(false);
  const [skipEmpty, setSkipEmpty] = useState(false);
  return { searchOpen, setSearchOpen, showTimings, setShowTimings, minimap, setMinimap, zoomControls, setZoomControls, loupe, setLoupe, notes, setNotes, textView, setTextView, skipEmpty, setSkipEmpty };
}

export type ViewOptions = ReturnType<typeof useViewOptions>;
