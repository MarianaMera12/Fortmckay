import { createClient } from "@/lib/supabase/client";

import type {
  GolfContact,
  GolfReservation,
  GolfSelection,
  GolfStatus,
} from "@/lib/golf";

export {
  golfError,
  golfAvailabilityChanged,
} from "@/lib/golf-errors";

// ======================================================
// RESOURCES
// ======================================================

export async function listGolfResources(id?: string) {
  const { data, error } = await createClient().rpc(
    "list_golf_resources",
    id ? { p_id: id } : {}
  );

  if (error) throw error;

  return data;
}

export async function listAdminGolfResources() {
  const { data, error } = await createClient()
    .from("resources")
    .select()
    .order("name")
    .order("id");

  if (error) throw error;

  return data;
}

// ======================================================
// AVAILABILITY
// ======================================================

export async function getGolfAvailability(
  selection: Omit<GolfSelection, "startAt">,
  excludeId?: string
) {
  const { data, error } = await createClient().rpc(
    "golf_availability",
    {
      p_date: selection.date,
      p_resource_id: selection.resourceId,
      p_holes_count: selection.holes,
      p_players_count: selection.players,

      ...(excludeId
        ? { p_exclude_id: excludeId }
        : {}),
    }
  );

  if (error) throw error;

  return data;
}

// ======================================================
// RPC ARGUMENTS
// ======================================================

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

// ======================================================
// PUBLIC RESERVATIONS
// ======================================================

export async function createPublicGolfReservation(
  selection: GolfSelection,
  contact: GolfContact
) {
  const { data, error } = await createClient().rpc(
    "create_golf_reservation",
    {
      ...reservationArgs(selection),
      ...contactArgs(contact),
    }
  );

  if (error) throw error;

  return data;
}

// ======================================================
// ADMIN RESERVATIONS
// ======================================================

export async function createAdminGolfReservation(
  selection: GolfSelection,
  member: string | GolfContact
) {
  const { data, error } = await createClient().rpc(
    "admin_create_golf_reservation",
    {
      ...reservationArgs(selection),

      ...(typeof member === "string"
        ? { p_member_id: member }
        : contactArgs(member)),
    }
  );

  if (error) throw error;

  return data;
}

export async function updateGolfReservation(
  booking: GolfReservation,
  selection: GolfSelection
) {
  const { error } = await createClient().rpc(
    "admin_update_golf_reservation",
    {
      ...reservationArgs(selection),
      p_id: booking.id,
      p_updated_at: booking.updated_at,
    }
  );

  if (error) throw error;
}

export async function setGolfReservationStatus(
  booking: GolfReservation,
  status: GolfStatus
) {
  const { error } = await createClient().rpc(
    "admin_set_golf_reservation_status",
    {
      p_id: booking.id,
      p_updated_at: booking.updated_at,
      p_status: status,
    }
  );

  if (error) throw error;
}

export async function listGolfReservations(
  date: string
) {
  const { data, error } = await createClient().rpc(
    "admin_golf_reservations_on_date",
    {
      p_date: date,
    }
  );

  if (error) throw error;

  return data;
}

export async function getGolfReservation(
  id: string
) {
  const { data, error } = await createClient()
    .from("golf_reservations")
    .select()
    .eq("id", id)
    .single();

  if (error) throw error;

  return data;
}

// ======================================================
// GOLF MEMBERS
// ======================================================

export const GOLF_MEMBERS_PAGE_SIZE = 20;

export async function listGolfMembers(
  search = "",
  page = 0,
  pageSize = GOLF_MEMBERS_PAGE_SIZE
) {
  const { data, error, count } = await createClient()
    .rpc(
      "admin_search_golf_members",
      {
        p_search: search,
      },
      {
        count: "exact",
      }
    )
    .order("first_name")
    .order("last_name")
    .order("id")
    .range(
      page * pageSize,
      (page + 1) * pageSize - 1
    );

  if (error) throw error;

  return {
    rows: data,
    total: count ?? 0,
  };
}

export async function getGolfMember(
  id: string
) {
  const { data, error } = await createClient()
    .from("golf_members")
    .select()
    .eq("id", id)
    .single();

  if (error) throw error;

  return data;
}

export async function saveGolfMember(
  contact: GolfContact,
  id?: string
) {
  const members = createClient()
    .from("golf_members");

  const { error } = await (
    id
      ? members
          .update(contact)
          .eq("id", id)
          .select("id")
          .single()
      : members.insert(contact)
  );

  if (error) throw error;
}

// ======================================================
// MEMBER RESERVATION HISTORY
// ======================================================

export async function listGolfMemberReservations(
  id: string,
  page = 0
) {
  const { data, count, error } = await createClient()
    .from("golf_reservations")
    .select("*", { count: "exact" })
    .eq("golf_member_id", id)
    .order("start_at", { ascending: false })
    .order("id")
    .range(
      page * GOLF_MEMBERS_PAGE_SIZE,
      (page + 1) * GOLF_MEMBERS_PAGE_SIZE - 1
    );

  if (error) throw error;

  return {
    rows: data,
    total: count ?? 0,
  };
}