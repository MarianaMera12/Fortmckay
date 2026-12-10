"use client";

import { useEffect, useState, type FormEvent } from "react";
import { GolfBookingFields, GolfContactFields } from "@/components/community/GolfBookingFields";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { SearchInput } from "@/components/ui/SearchInput";
import {
  EMPTY_GOLF_CONTACT, golfDate, golfSelection, type GolfMember,
  type GolfReservation, type GolfResource, type GolfSelection,
} from "@/lib/golf";
import { useDebounce } from "@/lib/hooks/useDebounce";
import { createAdminGolfReservation, golfError, listGolfMembers, updateGolfReservation } from "@/lib/queries/golf";

export function GolfReservationEditor({ booking, date, resources, onClose, onSave }: {
  booking?: GolfReservation;
  date: string;
  resources: GolfResource[];
  onClose: () => void;
  onSave: (date: string) => void;
}) {
  const activeResources = resources.filter(({ is_active }) => is_active);
  const [selection, setSelection] = useState<GolfSelection>(() => booking ? {
    date: golfDate.format(new Date(booking.start_at)),
    resourceId: booking.resource_id,
    holes: booking.holes_count === 18 ? 18 : 9,
    players: booking.players_count,
    startAt: activeResources.some(({ id }) => id === booking.resource_id) ? booking.start_at : "",
  } : golfSelection(date, activeResources[0]?.id));
  const [newMember, setNewMember] = useState(false);
  const [contact, setContact] = useState(EMPTY_GOLF_CONTACT);
  const [member, setMember] = useState<GolfMember>();
  const [search, setSearch] = useState("");
  const term = useDebounce(search.trim());
  const [suggestions, setSuggestions] = useState<GolfMember[]>();
  const [searchError, setSearchError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (booking || newMember || member || !term) return;
    let active = true;
    setSuggestions(undefined);
    setSearchError("");
    listGolfMembers(term, 0, 6).then(({ rows }) => {
      if (active) setSuggestions(rows);
    }).catch((failure) => {
      if (active) setSearchError(golfError(failure, "Could not search Golf members."));
    });
    return () => { active = false; };
  }, [booking, newMember, member, term]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !selection.startAt || (!booking && !newMember && !member)) return;
    setBusy(true);
    setError("");
    try {
      if (booking) await updateGolfReservation(booking, selection);
      else if (newMember) await createAdminGolfReservation(selection, contact);
      else if (member) await createAdminGolfReservation(selection, member.id);
      onSave(selection.date);
    } catch (failure) {
      setError(golfError(failure, "Could not save the reservation. Please try again."));
      setSelection((current) => ({ ...current, startAt: "" }));
      setRevision((value) => value + 1);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open size="lg" title={booking ? "Edit reservation" : "Quick Reservation"}
      subtitle={booking ? booking.name : "Select a Golf member and an available simulator time."}
      onClose={() => { if (!busy) onClose(); }}>
      <form onSubmit={save}>
        <fieldset disabled={busy}>
          {!booking && (
            <div className="mb-5">
              <div className="mb-3 flex flex-wrap gap-2">
                <Button type="button" variant={newMember ? "ghost" : "primary"} onClick={() => setNewMember(false)}>Existing member</Button>
                <Button type="button" variant={newMember ? "primary" : "ghost"} onClick={() => setNewMember(true)}>New member</Button>
              </div>
              {newMember && <GolfContactFields contact={contact} onChange={setContact} />}
              {!newMember && member && (
                <p className="text-sm">
                  {member.first_name} {member.last_name} · {member.email}
                  <button type="button" className="ml-3 underline" onClick={() => setMember(undefined)}>Change</button>
                </p>
              )}
              {!newMember && !member && (
                <>
                  <SearchInput value={search} onChange={setSearch} placeholder="Search Golf members by name, email or phone…" />
                  {searchError && <p role="alert" className="mt-2 text-sm text-danger">{searchError}</p>}
                  {term && suggestions?.length === 0 && <p className="mt-2 text-sm">No Golf members found.</p>}
                  {term && suggestions && (
                    <ul className="mt-2 divide-y divide-black/10">
                      {suggestions.map((row) => (
                        <li key={row.id}>
                          <button type="button" className="w-full rounded-lg p-2 text-left text-sm hover:bg-cream" onClick={() => setMember(row)}>
                            {row.first_name} {row.last_name} · {row.email}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          )}
          <GolfBookingFields selection={selection} resources={activeResources} excludeId={booking?.id}
            revision={revision} onChange={setSelection} />
          {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
          <div className="mt-5 flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={busy || !selection.startAt || (!booking && !newMember && !member)}>
              {busy ? "Saving…" : "Save reservation"}
            </Button>
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}
