"use client";

import { useEffect, useState } from "react";
import { TableSkeleton } from "@/components/admin/AdminSkeleton";
import { PageHeader } from "@/components/admin/PageHeader";
import { QuickCheckIn } from "@/components/admin/QuickCheckIn";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { StatusChip } from "@/components/ui/StatusChip";
import { CHECK_ACTIVITY_PAGE_SIZE, checkOut, listCheckActivityPage } from "@/lib/queries/attendance";
import { formatTimestamp } from "@/lib/utils";

export default function CheckInPage() {
  const [request, setRequest] = useState({ page: 0 });
  const [response, setResponse] = useState<{
    request: typeof request;
    data: Awaited<ReturnType<typeof listCheckActivityPage>> | null;
  } | null>(null);
  const [checkingOutId, setCheckingOutId] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState("");
  const [searchRefreshKey, setSearchRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listCheckActivityPage(request.page, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResponse({ request, data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResponse({ request, data: null });
      });
    return () => controller.abort();
  }, [request]);

  const current = response?.request === request ? response : null;
  const activity = current?.data;
  const loading = current === null;
  const page = activity?.page ?? request.page;
  const pages = Math.ceil((response?.data?.total ?? 0) / CHECK_ACTIVITY_PAGE_SIZE);
  const firstRecord = page * CHECK_ACTIVITY_PAGE_SIZE + 1;
  const lastRecord = firstRecord + (activity?.rows.length ?? 0) - 1;

  async function checkoutFromActivity(attendanceId: string) {
    setCheckingOutId(attendanceId);
    setCheckoutError("");
    try {
      await checkOut(attendanceId);
      setSearchRefreshKey((key) => key + 1);
      setRequest({ page: 0 });
    } catch {
      setCheckoutError("Could not check out this member. Please try again.");
    } finally {
      setCheckingOutId(null);
    }
  }

  return (
    <>
      <PageHeader title="Check-ins" subtitle="Review gym attendance and check members in or out." />

      <div className="flex flex-col gap-5 px-8 py-6">
        <Card>
          <CardTitle>Find a member</CardTitle>
          <QuickCheckIn refreshKey={searchRefreshKey} onChanged={() => setRequest({ page: 0 })} />
        </Card>

        <Card>
          <CardTitle>Check-in activity</CardTitle>
          {checkoutError && (
            <p role="alert" className="mb-4 text-[13.5px] text-danger">{checkoutError}</p>
          )}
          {loading && <TableSkeleton label="Loading check-in activity…" columns={4} />}
          {activity && activity.rows.length > 0 && <table className="w-full text-left">
            <thead>
              <tr className="border-b border-black/5 text-[13px] tracking-widest text-black/45">
                <th className="pb-2.5 font-normal">MEMBER</th>
                <th className="pb-2.5 font-normal">CHECK-IN</th>
                <th className="pb-2.5 font-normal">CHECK-OUT</th>
                <th className="pb-2.5 text-right font-normal">STATUS</th>
              </tr>
            </thead>
            <tbody>
              {activity.rows.map((r) => (
                <tr key={r.id} className="border-b border-black/5">
                  <td className="py-3 text-[14.5px]">
                    {r.members ? `${r.members.first_name} ${r.members.last_name}` : "Member"}
                    <span className="block text-[12.5px] text-black/40">
                      {r.members?.phone}
                    </span>
                  </td>
                  <td className="py-3 text-sm">{formatTimestamp(r.check_in)}</td>
                  <td className="py-3 text-sm">{formatTimestamp(r.check_out)}</td>
                  <td className="py-3 text-right">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <StatusChip inside={!r.check_out} />
                      {r.check_out === null && (
                        <Button
                          type="button"
                          variant="gold"
                          disabled={checkingOutId !== null}
                          onClick={() => void checkoutFromActivity(r.id)}
                        >
                          {checkingOutId === r.id ? "Checking out…" : "Check-out"}
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>}
          {current && !activity && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <p role="alert" className="text-[13.5px] text-danger">
                Could not load check-in activity. Please try again.
              </p>
              <Button type="button" variant="ghost" onClick={() => setRequest({ page })}>
                Retry
              </Button>
            </div>
          )}
          {activity?.total === 0 && (
            <p role="status" className="py-8 text-center text-sm text-black/50">
              No activity recorded.
            </p>
          )}
          {activity && activity.rows.length > 0 && (
            <p role="status" className="mt-4 text-sm text-black/60">
              Showing {firstRecord === lastRecord ? firstRecord : `${firstRecord}–${lastRecord}`} of{" "}
              {activity.total} {activity.total === 1 ? "record" : "records"}
            </p>
          )}
          {pages > 1 && (
            <nav aria-label="Check activity pages" className="mt-4 flex flex-wrap items-center gap-3 sm:justify-end">
              <Button type="button" variant="ghost" disabled={loading || page === 0} onClick={() => setRequest({ page: page - 1 })}>
                Previous
              </Button>
              <span className="text-sm text-black/60">Page {page + 1} of {pages}</span>
              <Button type="button" variant="ghost" disabled={loading || page + 1 >= pages} onClick={() => setRequest({ page: page + 1 })}>
                Next
              </Button>
            </nav>
          )}
        </Card>
      </div>
    </>
  );
}
