import { createClient } from "@/lib/supabase/client";
import { withCounts } from "@/lib/queries/classes";
import {
  AlreadyReservedError,
  ClassFullError,
  ClassPastError,
} from "@/lib/queries/reservations";
import type { ClassWithCount, GymClass } from "@/lib/types";
import { addDays, toISODate } from "@/lib/utils";

/** Rules from the centre: max 4 players per slot, 9 holes = 2 h, 18 holes = 4 h. */
export const GOLF_MAX_PLAYERS = 4;
export type GolfHoles = 9 | 18;
export const GOLF_HOURS: Record<GolfHoles, number> = { 9: 2, 18: 4 };

export interface GolfSlotInput {
  date: string;
  /** "HH:MM" */
  start_time: string;
  holes: GolfHoles;
  capacity: number;
}

export class GolfOverlapError extends Error {
  constructor() {
    super("Another golf slot already covers part of that time.");
    this.name = "GolfOverlapError";
  }
}

export class ReservationNotFoundError extends Error {
  constructor() {
    super("No matching reservation was found.");
    this.name = "ReservationNotFoundError";
  }
}

export class SameSlotError extends Error {
  constructor() {
    super("That is already the booked time.");
    this.name = "SameSlotError";
  }
}

/** Turns a Postgres exception from the golf functions into a typed error. */
function mapGolfError(error: { message: string }): Error {
  const m = error.message;
  if (m.includes("CLASS_FULL")) return new ClassFullError();
  if (m.includes("CLASS_PAST")) return new ClassPastError();
  if (m.includes("ALREADY_RESERVED")) return new AlreadyReservedError();
  if (m.includes("RESERVATION_NOT_FOUND")) return new ReservationNotFoundError();
  if (m.includes("SAME_SLOT")) return new SameSlotError();
  if (m.includes("GOLF_OVERLAP")) return new GolfOverlapError();
  return new Error(m);
}

/** "9 holes" / "18 holes" label for a slot, derived from its duration. */
export function holesOf(slot: Pick<GymClass, "start_time" | "end_time">): GolfHoles {
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return toMin(slot.end_time) - toMin(slot.start_time) >= 180 ? 18 : 9;
}

/** End time ("HH:MM") for a start time + holes, or null if it would run past midnight. */
export function golfEndTime(start: string, holes: GolfHoles): string | null {
  const [h, m] = start.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  const end = h * 60 + m + GOLF_HOURS[holes] * 60;
  if (end >= 24 * 60) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(end / 60))}:${pad(end % 60)}`;
}

function toRow(input: GolfSlotInput) {
  const end = golfEndTime(input.start_time, input.holes);
  if (!end) throw new Error("A slot can't run past midnight.");
  return {
    kind: "golf" as const,
    name: `${input.holes} holes`,
    instructor: "",
    date: input.date,
    start_time: input.start_time,
    end_time: end,
    capacity: input.capacity,
  };
}

export async function createGolfSlot(input: GolfSlotInput): Promise<void> {
  const { error } = await createClient().from("classes").insert(toRow(input));
  if (error) throw mapGolfError(error);
}

export async function updateGolfSlot(id: string, input: GolfSlotInput): Promise<void> {
  const { error } = await createClient().from("classes").update(toRow(input)).eq("id", id);
  if (error) throw mapGolfError(error);
}

/** Golf slots that haven't started yet (next ~60 days), with reservation counts. */
export async function listUpcomingGolfSlots(days = 60): Promise<ClassWithCount[]> {
  const today = new Date();
  const { data, error } = await createClient()
    .from("classes")
    .select("*")
    .eq("kind", "golf")
    .gte("date", toISODate(today))
    .lte("date", toISODate(addDays(today, days)))
    .order("date", { ascending: true })
    .order("start_time", { ascending: true });
  if (error) throw error;
  const rows = ((data ?? []) as GymClass[]).filter(
    (c) => new Date(`${c.date}T${c.start_time}`) >= today
  );
  return withCounts(rows);
}

// --- Public self-service (identified by the email + phone used to book) ------

export interface MyGolfReservation {
  reservation_id: string;
  class_id: string;
  slot_name: string;
  slot_date: string;
  slot_start: string;
  slot_end: string;
}

export async function findMyGolfReservations(
  email: string,
  phone: string
): Promise<MyGolfReservation[]> {
  const { data, error } = await createClient().rpc("my_golf_reservations", {
    p_email: email,
    p_phone: phone,
  });
  if (error) throw mapGolfError(error);
  return (data ?? []) as MyGolfReservation[];
}

export async function cancelMyGolfReservation(
  reservationId: string,
  email: string,
  phone: string
): Promise<void> {
  const { error } = await createClient().rpc("cancel_my_golf_reservation", {
    p_reservation_id: reservationId,
    p_email: email,
    p_phone: phone,
  });
  if (error) throw mapGolfError(error);
}

export async function moveMyGolfReservation(
  reservationId: string,
  email: string,
  phone: string,
  newClassId: string
): Promise<void> {
  const { error } = await createClient().rpc("move_my_golf_reservation", {
    p_reservation_id: reservationId,
    p_email: email,
    p_phone: phone,
    p_new_class_id: newClassId,
  });
  if (error) throw mapGolfError(error);
}

// --- Admin ------------------------------------------------------------------

export async function adminMoveGolfReservation(
  reservationId: string,
  newClassId: string
): Promise<void> {
  const { error } = await createClient().rpc("admin_move_golf_reservation", {
    p_reservation_id: reservationId,
    p_new_class_id: newClassId,
  });
  if (error) throw mapGolfError(error);
}
