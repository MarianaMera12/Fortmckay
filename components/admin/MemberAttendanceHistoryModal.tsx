"use client";

import { useEffect, useState } from "react";
import { TableSkeleton } from "@/components/admin/AdminSkeleton";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import {
  MEMBER_ATTENDANCE_PAGE_SIZE,
  listMemberAttendance,
} from "@/lib/queries/attendance";
import type { Attendance, Member } from "@/lib/types";
import { fullName } from "@/lib/utils";

type HistoryMember = Pick<Member, "id" | "first_name" | "last_name" | "phone">;
type AttendancePage = Awaited<ReturnType<typeof listMemberAttendance>>;

const timeZone = "America/Edmonton";
const dateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone, year: "numeric", month: "short", day: "numeric",
});
const timeFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone, hour: "numeric", minute: "2-digit", hour12: true,
});

function formatVisitTimestamp(value: string) {
  const timestamp = new Date(value);
  if (Number.isNaN(timestamp.getTime())) return null;
  return { date: dateFormat.format(timestamp), time: timeFormat.format(timestamp) };
}

function AttendanceRow({ visit }: { visit: Attendance }) {
  const checkIn = formatVisitTimestamp(visit.check_in);
  const checkOut = visit.check_out === null ? null : formatVisitTimestamp(visit.check_out);

  return (
    <tr className="border-t border-black/5">
      <td className="py-3 pr-2">{checkIn?.date ?? "—"}</td>
      <td className="py-3 pr-2">{checkIn?.time ?? "—"}</td>
      <td className="py-3">
        {visit.check_out === null ? (
          <span className="font-medium text-[#705b2c]">In progress</span>
        ) : (
          <>
            {checkOut?.time ?? "—"}
            {checkOut && checkOut.date !== checkIn?.date && (
              <span className="block text-xs text-black/60">{checkOut.date}</span>
            )}
          </>
        )}
      </td>
    </tr>
  );
}

export function MemberAttendanceHistoryModal({
  member,
  onClose,
}: {
  member: HistoryMember | null;
  onClose: () => void;
}) {
  if (!member) return null;

  return (
    <Modal open title="Attendance History" onClose={onClose} size="lg" manageFocus>
      <MemberAttendanceHistory key={member.id} member={member} />
    </Modal>
  );
}

function MemberAttendanceHistory({ member }: { member: HistoryMember }) {
  const [request, setRequest] = useState({ page: 0 });
  const [response, setResponse] = useState<{
    request: typeof request;
    history: AttendancePage | null;
    total: number | null;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    listMemberAttendance(member.id, request.page, controller.signal)
      .then((history) => {
        if (controller.signal.aborted) return;
        setResponse({ request, history, total: history.total });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setResponse((previous) => ({ request, history: null, total: previous?.total ?? null }));
      });
    return () => controller.abort();
  }, [member.id, request]);

  const currentResponse = response?.request === request ? response : null;
  const history = currentResponse?.history;
  const total = response?.total ?? null;
  const page = history?.page ?? request.page;
  const pages = total === null ? 0 : Math.ceil(total / MEMBER_ATTENDANCE_PAGE_SIZE);
  const firstVisit = page * MEMBER_ATTENDANCE_PAGE_SIZE + 1;
  const lastVisit = firstVisit + (history?.rows.length ?? 0) - 1;

  return (
    <div className="mt-4 flex flex-col gap-4 text-[#1F1F26]">
      <div className="rounded-xl bg-[#F2F2F2] p-4">
        <p className="break-words font-medium">{fullName(member)}</p>
        <p className="break-words text-sm text-black/60">{member.phone}</p>
      </div>

      <Card>
        <h3 className="text-sm font-medium">Total Gym Visits</h3>
        <p className="my-1 text-4xl font-medium tabular-nums text-[#705b2c]">
          {total?.toLocaleString("en-CA") ?? "—"}
        </p>
        <p className="text-sm text-black/60">All-time attendance</p>
      </Card>

      {!currentResponse && <TableSkeleton label="Loading attendance history…" columns={3} rows={4} />}
      {currentResponse && !history && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-danger">
            Unable to load attendance history. Please try again.
          </p>
          <Button type="button" variant="ghost" onClick={() => setRequest({ page })}>
            Retry
          </Button>
        </div>
      )}
      {history && history.total === 0 && (
        <p role="status" className="py-4 text-center text-sm text-black/60">
          No attendance history yet.
        </p>
      )}
      {history && history.rows.length > 0 && (
        <>
          <table aria-label="Gym visits" className="w-full table-fixed text-left text-xs sm:text-sm">
            <thead>
              <tr className="text-black/60">
                <th scope="col" className="pb-2.5 pr-2 font-normal">Date</th>
                <th scope="col" className="pb-2.5 pr-2 font-normal">Check-in</th>
                <th scope="col" className="pb-2.5 font-normal">Check-out</th>
              </tr>
            </thead>
            <tbody>
              {history.rows.map((visit) => <AttendanceRow key={visit.id} visit={visit} />)}
            </tbody>
          </table>
          <p role="status" className="text-sm text-black/60">
            Showing {firstVisit === lastVisit ? firstVisit : `${firstVisit}–${lastVisit}`} of{" "}
            {history.total} {history.total === 1 ? "visit" : "visits"}
          </p>
        </>
      )}

      {pages > 1 && (
        <nav aria-label="Attendance history pages" className="flex flex-wrap items-center gap-3 sm:justify-end">
          <Button type="button" variant="ghost" disabled={page === 0} onClick={() => setRequest({ page: page - 1 })}>
            Previous
          </Button>
          <span className="text-sm text-black/60">Page {page + 1} of {pages}</span>
          <Button type="button" variant="ghost" disabled={page + 1 >= pages} onClick={() => setRequest({ page: page + 1 })}>
            Next
          </Button>
        </nav>
      )}
    </div>
  );
}
