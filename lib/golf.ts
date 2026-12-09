import type { Database, Enums, Tables } from "@/types/supabase";

export const GOLF_TIME_ZONE = "America/Edmonton";
export const GOLF_MAX_PLAYERS = 4;
export const GOLF_PACKAGES = {
  9: { label: "Half Round", holes: 9, durationMinutes: 90 },
  18: { label: "Full Round", holes: 18, durationMinutes: 180 },
} as const;

export type GolfRound = keyof typeof GOLF_PACKAGES;
export type GolfMember = Tables<"golf_members">;
export type GolfReservation = Tables<"golf_reservations">;
export type GolfResource = Tables<"resources">;
export type GolfStatus = Enums<"golf_reservation_status">;
export type GolfSlot = Database["public"]["Functions"]["golf_availability"]["Returns"][number];
export type GolfContact = Pick<GolfMember, "first_name" | "last_name" | "phone" | "email">;

export const EMPTY_GOLF_CONTACT: GolfContact = {
  first_name: "",
  last_name: "",
  phone: "",
  email: "",
};

export const GOLF_STATUS_LABELS: Record<GolfStatus, string> = {
  confirmed: "Confirmed",
  in_progress: "On course",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No show",
};

export const GOLF_STATUS_TRANSITIONS: Record<GolfStatus, GolfStatus[]> = {
  confirmed: ["in_progress", "cancelled", "no_show"],
  in_progress: ["completed"],
  completed: [],
  cancelled: [],
  no_show: [],
};

const ALBERTA_TIME_START = Date.parse("2026-11-01T06:00:00Z");
const zoneHasAlbertaTime = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  hourCycle: "h23",
  timeZone: GOLF_TIME_ZONE,
}).format(new Date("2026-12-01T18:00:00Z")) === "12";

function edmontonFormatter(locale: string, options: Intl.DateTimeFormatOptions) {
  const edmonton = new Intl.DateTimeFormat(locale, { ...options, timeZone: GOLF_TIME_ZONE });
  const alberta = new Intl.DateTimeFormat(locale, { ...options, timeZone: "Etc/GMT+6" });
  return {
    format(date: Date) {
      return (!zoneHasAlbertaTime && date.getTime() >= ALBERTA_TIME_START ? alberta : edmonton).format(date);
    },
  };
}

export const golfDate = edmontonFormatter("en-CA", {
  dateStyle: "short",
});

export const golfTime = edmontonFormatter("en-US", {
  hour: "numeric",
  minute: "2-digit",
});

export function golfTimeRange(booking: { start_at: string; end_at: string }) {
  return `${golfTime.format(new Date(booking.start_at))} – ${golfTime.format(new Date(booking.end_at))}`;
}

export function golfRoundLabel(holes: GolfRound) {
  return `${holes} Holes — ${GOLF_PACKAGES[holes].durationMinutes / 60} Hours`;
}

export interface GolfSelection {
  date: string;
  resourceId: string;
  holes: GolfRound;
  players: number;
  startAt: string;
}

export function golfSelection(date: string, resourceId = ""): GolfSelection {
  return { date, resourceId, holes: 9, players: 1, startAt: "" };
}
