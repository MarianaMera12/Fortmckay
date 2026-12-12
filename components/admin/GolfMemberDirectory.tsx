"use client";

import { useEffect, useState, type FormEvent } from "react";
import { TableSkeleton } from "@/components/admin/AdminSkeleton";
import { GolfContactFields } from "@/components/community/GolfBookingFields";
import { RowAction } from "@/components/admin/RowAction";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { SearchInput } from "@/components/ui/SearchInput";
import { EMPTY_GOLF_CONTACT, GOLF_STATUS_LABELS, golfDate, golfTimeRange, type GolfMember } from "@/lib/golf";
import { useDebounce } from "@/lib/hooks/useDebounce";
import {
  GOLF_MEMBERS_PAGE_SIZE,
  getGolfMember,
  golfError,
  listGolfMemberReservations,
  listGolfMembers,
  saveGolfMember,
} from "@/lib/queries/golf";

function Pagination({ page, total, onChange }: { page: number; total: number; onChange: (page: number) => void }) {
  const pages = Math.ceil(total / GOLF_MEMBERS_PAGE_SIZE);
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pagination" className="mt-4 flex flex-wrap items-center justify-end gap-3 text-sm">
      <Button variant="ghost" disabled={page === 0} onClick={() => onChange(page - 1)}>Previous</Button>
      <span>Page {page + 1} of {pages}</span>
      <Button variant="ghost" disabled={page + 1 >= pages} onClick={() => onChange(page + 1)}>Next</Button>
    </nav>
  );
}

function MemberEditor({ member, onClose, onSave }: {
  member: GolfMember | null;
  onClose: () => void;
  onSave: () => void;
}) {
  const [contact, setContact] = useState(member ? {
    first_name: member.first_name, last_name: member.last_name, phone: member.phone, email: member.email,
  } : EMPTY_GOLF_CONTACT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await saveGolfMember(contact, member?.id);
      onSave();
    } catch (failure) {
      setError(golfError(failure, "Could not save this Golf member."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title={member ? "Edit Golf member" : "Add Golf member"} onClose={() => { if (!busy) onClose(); }}>
      <form className="mt-4" onSubmit={save}>
        <fieldset disabled={busy}>
          <GolfContactFields contact={contact} onChange={setContact} />
          {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
          <div className="mt-4 flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="blue">{busy ? "Saving…" : "Save member"}</Button>
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}

export function GolfMemberHistory({ id, onClose }: { id: string; onClose: () => void }) {
  const [member, setMember] = useState<GolfMember>();
  const [history, setHistory] = useState<Awaited<ReturnType<typeof listGolfMemberReservations>>>();
  const [page, setPage] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setHistory(undefined);
    setError("");
    Promise.all([getGolfMember(id), listGolfMemberReservations(id, page)])
      .then(([record, bookings]) => { if (active) { setMember(record); setHistory(bookings); } })
      .catch((failure) => { if (active) setError(golfError(failure, "Could not load the member's reservation history.")); });
    return () => { active = false; };
  }, [id, page]);

  return (
    <Modal open title={member ? `${member.first_name} ${member.last_name}` : "Golf member"}
      subtitle={member ? `${member.email} · ${member.phone}` : undefined} onClose={onClose}>
      <h3 className="font-medium">Reservation history</h3>
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      {!history && !error && <TableSkeleton label="Loading reservations…" columns={2} rows={3} className="mt-3" />}
      {history?.rows.length === 0 && <p className="mt-3 text-sm">No reservations yet.</p>}
      {history && (
        <>
          <ul className="mt-2 divide-y divide-black/10">
            {history.rows.map((booking) => (
              <li key={booking.id} className="py-3 text-sm">
                <p>{golfDate.format(new Date(booking.start_at))} · {golfTimeRange(booking)}</p>
                <p className="text-black/60">{booking.holes_count} holes · {booking.players_count} players · {GOLF_STATUS_LABELS[booking.status]}</p>
              </li>
            ))}
          </ul>
          <Pagination page={page} total={history.total} onChange={setPage} />
        </>
      )}
    </Modal>
  );
}

export function GolfMemberDirectory() {
  const [search, setSearch] = useState("");
  const term = useDebounce(search);
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<Awaited<ReturnType<typeof listGolfMembers>>>();
  const [editor, setEditor] = useState<{ member: GolfMember | null }>();
  const [historyId, setHistoryId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setError("");
    setResult(undefined);
    listGolfMembers(term, page)
      .then((data) => { if (active) setResult(data); })
      .catch((failure) => { if (active) setError(golfError(failure, "Could not load Golf members.")); });
    return () => { active = false; };
  }, [term, page, revision]);

  return (
    <div className="flex flex-col gap-5 px-5 py-6 sm:px-8">
      <Card className="flex flex-wrap items-center gap-4">
        <SearchInput value={search} onChange={(value) => { setSearch(value); setPage(0); }}
          placeholder="Search by name, phone or email…" />
        <Button variant="blue" onClick={() => setEditor({ member: null })}>Add member</Button>
      </Card>
      <Card>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {!result && !error && <TableSkeleton label="Loading Golf members…" columns={3} />}
        {result?.rows.length === 0 && <p className="text-sm">No Golf members match that search.</p>}
        {result && (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-[32rem] w-full text-left text-sm">
                <thead><tr><th className="pb-2 font-medium">Name</th><th className="pb-2 font-medium">Contact</th><th className="pb-2 font-medium">Actions</th></tr></thead>
                <tbody>
                  {result.rows.map((member) => (
                    <tr key={member.id} className="border-t border-black/10">
                      <td className="py-3 pr-4">{member.first_name} {member.last_name}</td>
                      <td className="py-3 pr-4">{member.phone}<span className="block text-black/60">{member.email}</span></td>
                      <td className="py-3">
                        <div className="flex flex-wrap gap-2">
                          <RowAction aria-label={`Edit ${member.first_name} ${member.last_name}`} onClick={() => setEditor({ member })}>
                            Edit
                          </RowAction>
                          <RowAction variant="secondary" aria-label={`History of ${member.first_name} ${member.last_name}`} onClick={() => setHistoryId(member.id)}>
                            History
                          </RowAction>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} total={result.total} onChange={setPage} />
          </>
        )}
      </Card>
      {editor && <MemberEditor member={editor.member} onClose={() => setEditor(undefined)}
        onSave={() => { setEditor(undefined); setRevision((value) => value + 1); }} />}
      {historyId && <GolfMemberHistory id={historyId} onClose={() => setHistoryId("")} />}
    </div>
  );
}
