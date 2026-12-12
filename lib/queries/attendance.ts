import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import type { Attendance, AttendanceWithMember } from "@/lib/types";
import type { Database } from "@/types/supabase";

const WITH_MEMBER =
  "id, member_id, check_in, check_out, members(id, first_name, last_name, phone, member_id)";

export const MEMBER_ATTENDANCE_PAGE_SIZE = 10;

export async function listMemberAttendance(
  memberId: string,
  page = 0,
  signal?: AbortSignal
): Promise<{ rows: Attendance[]; total: number; page: number }> {
  const supabase: SupabaseClient<Database> = createClient();
  const offset = page * MEMBER_ATTENDANCE_PAGE_SIZE;
  const query = supabase
    .from("attendance")
    .select("id, member_id, check_in, check_out", { count: "exact" })
    .eq("member_id", memberId)
    .order("check_in", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + MEMBER_ATTENDANCE_PAGE_SIZE - 1);

  const { data, error, count } = await (signal ? query.abortSignal(signal) : query);
  // A later page may disappear if visits are removed between requests.
  if (error?.code === "PGRST103" && page > 0) {
    return listMemberAttendance(memberId, 0, signal);
  }
  if (error) throw error;
  if (data === null || count === null) throw new Error("Attendance history response is incomplete.");
  return { rows: data, total: count, page };
}

export async function getOccupancy(): Promise<number> {
  const supabase = createClient();
  const { count, error } = await supabase
    .from("attendance")
    .select("id", { count: "exact", head: true })
    .is("check_out", null);
  if (error) throw error;
  return count ?? 0;
}

export async function listRecentActivity(limit = 10): Promise<AttendanceWithMember[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("attendance")
    .select(WITH_MEMBER)
    .order("check_in", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as unknown as AttendanceWithMember[];
}

export const CHECK_ACTIVITY_PAGE_SIZE = 15;

export async function listCheckActivityPage(
  page = 0,
  signal?: AbortSignal
): Promise<{ rows: AttendanceWithMember[]; total: number; page: number }> {
  const supabase: SupabaseClient<Database> = createClient();
  const offset = page * CHECK_ACTIVITY_PAGE_SIZE;
  const query = supabase
    .from("attendance")
    .select(WITH_MEMBER, { count: "exact" })
    .order("check_in", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + CHECK_ACTIVITY_PAGE_SIZE - 1);

  const { data, error, count } = await (signal ? query.abortSignal(signal) : query);
  // A later page may disappear if attendance records are removed between requests.
  if (error?.code === "PGRST103" && page > 0) {
    return listCheckActivityPage(0, signal);
  }
  if (error) throw error;
  if (data === null || count === null) throw new Error("Check activity response is incomplete.");
  return { rows: data, total: count, page };
}

/** Open (not checked out) attendance row ids keyed by member id. */
export async function getOpenSessions(memberIds: string[]): Promise<Record<string, string>> {
  if (memberIds.length === 0) return {};
  const supabase = createClient();
  const { data, error } = await supabase
    .from("attendance")
    .select("id, member_id")
    .is("check_out", null)
    .in("member_id", memberIds);
  if (error) throw error;
  const map: Record<string, string> = {};
  ((data ?? []) as unknown as { id: string; member_id: string }[]).forEach((row) => {
    map[row.member_id] = row.id;
  });
  return map;
}

export async function checkIn(memberId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("attendance")
    .insert({ member_id: memberId, check_in: new Date().toISOString() });
  if (error) throw error;
}

export async function checkOut(attendanceId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("attendance")
    .update({ check_out: new Date().toISOString() })
    .eq("id", attendanceId)
    .is("check_out", null);
  if (error) throw error;
}
