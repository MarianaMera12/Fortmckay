import { createClient } from "@/lib/supabase/client";
import type { GolfContact, GolfReservation, GolfSelection, GolfStatus } from "@/lib/golf";

const MESSAGES: Record<string, string> = {
  GOLF_INVALID_CONTACT: "Enter a valid first name, last name, phone number and email address.",
  GOLF_INVALID_PLAYERS: "Choose a player count within the bay's capacity (up to four).",
  GOLF_INVALID_HOLES: "Choose 9 or 18 holes.",
  GOLF_INVALID_TIME: "Choose a valid reservation date and start time.",
  GOLF_OUTSIDE_HOURS: "Choose one of the listed start times. Sessions must finish by 10:00 PM.",
  GOLF_TIME_PAST: "Choose a start time that has not passed.",
  GOLF_TIME_TAKEN: "That time is no longer available. Please choose another.",
  GOLF_RESOURCE_INACTIVE: "This simulator bay is unavailable.",
  GOLF_RESOURCE_NOT_FOUND: "This simulator bay is unavailable.",
  GOLF_MEMBER_NOT_FOUND: "The Golf member could not be found.",
  GOLF_BOOKING_CHANGED: "This reservation has changed or is no longer available. Refresh and try again.",
  GOLF_UNAUTHORIZED: "You do not have permission to perform this operation.",
  GOLF_INVALID_TRANSITION: "This status change is not allowed.",
  GOLF_RATE_LIMIT: "This contact has reached the hourly reservation limit. Please try again later.",
  "23P01": "That time is no longer available. Please choose another.",
  "23514": "Check the details and try again.",
  "23502": "Please fill in all required fields.",
  "42501": "You do not have permission to perform this operation.",
};

export function golfError(error: unknown, fallback: string): string {
  if (typeof error !== "object" || error === null) return fallback;
  if ("code" in error && typeof error.code === "string" && Object.hasOwn(MESSAGES, error.code)) {
    return MESSAGES[error.code];
  }
  if ("message" in error && typeof error.message === "string" && Object.hasOwn(MESSAGES, error.message)) {
    return MESSAGES[error.message];
  }
  return fallback;
}

const AVAILABILITY_ERRORS = new Set([
  "GOLF_INVALID_PLAYERS",
  "GOLF_INVALID_TIME",
  "GOLF_OUTSIDE_HOURS",
  "GOLF_TIME_PAST",
  "GOLF_TIME_TAKEN",
  "GOLF_RESOURCE_INACTIVE",
  "GOLF_RESOURCE_NOT_FOUND",
]);

export function golfAvailabilityChanged(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  return ("code" in error && error.code === "23P01") ||
    ("message" in error && typeof error.message === "string" && AVAILABILITY_ERRORS.has(error.message));
}

export async function listGolfResources(id?: string) {
  const { data, error } = await createClient().rpc("list_golf_resources", id ? { p_id: id } : {});
  if (error) throw error;
  return data;
}

export async function listAdminGolfResources() {
  const { data, error } = await createClient().from("resources").select().order("name").order("id");
  if (error) throw error;
  return data;
}

export async function getGolfAvailability(selection: Omit<GolfSelection, "startAt">, excludeId?: string) {
  const { data, error } = await createClient().rpc("golf_availability", {
    p_date: selection.date,
    p_resource_id: selection.resourceId,
    p_holes_count: selection.holes,
    p_players_count: selection.players,
    ...(excludeId ? { p_exclude_id: excludeId } : {}),
  });
  if (error) throw error;
  return data;
}

function reservationArgs(selection: GolfSelection) {
  return {
    p_resource_id: selection.resourceId,
    p_start_at: selection.startAt,
    p_holes_count: selection.holes,
    p_players_count: selection.players,
  };
}

function contactArgs(contact: GolfContact) {
  return {
    p_first_name: contact.first_name,
    p_last_name: contact.last_name,
    p_phone: contact.phone,
    p_email: contact.email,
  };
}

export async function createPublicGolfReservation(selection: GolfSelection, contact: GolfContact) {
  const { data, error } = await createClient().rpc("create_golf_reservation", {
    ...reservationArgs(selection),
    ...contactArgs(contact),
  });
  if (error) throw error;
  return data;
}

export async function createAdminGolfReservation(selection: GolfSelection, member: string | GolfContact) {
  const { data, error } = await createClient().rpc("admin_create_golf_reservation", {
    ...reservationArgs(selection),
    ...(typeof member === "string" ? { p_member_id: member } : contactArgs(member)),
  });
  if (error) throw error;
  return data;
}

export async function updateGolfReservation(booking: GolfReservation, selection: GolfSelection) {
  const { error } = await createClient().rpc("admin_update_golf_reservation", {
    ...reservationArgs(selection),
    p_id: booking.id,
    p_updated_at: booking.updated_at,
  });
  if (error) throw error;
}

export async function setGolfReservationStatus(booking: GolfReservation, status: GolfStatus) {
  const { error } = await createClient().rpc("admin_set_golf_reservation_status", {
    p_id: booking.id,
    p_updated_at: booking.updated_at,
    p_status: status,
  });
  if (error) throw error;
}

export async function listGolfReservations(date: string) {
  const { data, error } = await createClient().rpc("admin_golf_reservations_on_date", { p_date: date });
  if (error) throw error;
  return data;
}

export async function getGolfReservation(id: string) {
  const { data, error } = await createClient().from("golf_reservations").select().eq("id", id).single();
  if (error) throw error;
  return data;
}

export const GOLF_MEMBERS_PAGE_SIZE = 20;

export async function listGolfMembers(search = "", page = 0, pageSize = GOLF_MEMBERS_PAGE_SIZE) {
  const { data, error, count } = await createClient()
    .rpc("admin_search_golf_members", { p_search: search }, { count: "exact" })
    .order("first_name").order("last_name").order("id")
    .range(page * pageSize, (page + 1) * pageSize - 1);
  if (error) throw error;
  return { rows: data, total: count ?? 0 };
}

export async function getGolfMember(id: string) {
  const { data, error } = await createClient().from("golf_members").select().eq("id", id).single();
  if (error) throw error;
  return data;
}

export async function saveGolfMember(contact: GolfContact, id?: string) {
  const members = createClient().from("golf_members");
  const { error } = await (id
    ? members.update(contact).eq("id", id).select("id").single()
    : members.insert(contact));
  if (error) throw error;
}

export async function listGolfMemberReservations(id: string, page = 0) {
  const { data, count, error } = await createClient().from("golf_reservations")
    .select("*", { count: "exact" }).eq("golf_member_id", id)
    .order("start_at", { ascending: false }).order("id")
    .range(page * GOLF_MEMBERS_PAGE_SIZE, (page + 1) * GOLF_MEMBERS_PAGE_SIZE - 1);
  if (error) throw error;
  return { rows: data, total: count ?? 0 };
}
