import { AlertTriangle, CheckCircle2, CircleDashed, type LucideIcon } from "lucide-react";
import { STATUS_LABELS } from "@/lib/display";
import type { CellStatus } from "@/lib/types";
import type { BadgeTone } from "@/components/ui/Badge";

// One place for how each answer state looks: an icon (shape) and a tone
// (color), so the states never rely on color alone.
export const STATUS_ICON: Record<CellStatus, LucideIcon> = {
  found: CheckCircle2,
  not_found: CircleDashed,
  unsupported: AlertTriangle,
};

export const STATUS_TONE: Record<CellStatus, BadgeTone> = {
  found: "verified",
  not_found: "absent",
  unsupported: "thrown",
};

export const STATUS_TEXT: Record<CellStatus, string> = {
  found: "Found, quote verified",
  not_found: STATUS_LABELS.not_found,
  unsupported: "Thrown out: quote not found in document",
};
