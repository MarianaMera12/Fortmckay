"use client";

import { Card } from "@/components/ui/Card";
import { SelectField } from "@/components/ui/Field";
import { GOLF_MAX_PLAYERS, GOLF_PACKAGES, type GolfResource, type GolfSelection } from "@/lib/golf";

const playerChoices = [1, 2, 3, 4];
const choiceStyle = "flex min-h-12 cursor-pointer flex-col items-center justify-center rounded-xl border border-black/10 bg-cream/60 px-2 py-1.5 text-center text-sm font-medium peer-checked:border-[#1d3858] peer-checked:bg-[#1d3858] peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#1d3858] peer-disabled:cursor-not-allowed peer-disabled:opacity-40";

export function GolfBookingConfiguration({ selection, resources, onChange }: {
  selection: GolfSelection;
  resources: Pick<GolfResource, "id" | "name" | "capacity">[];
  onChange: (change: Partial<GolfSelection>) => void;
}) {
  const maxPlayers = Math.min(GOLF_MAX_PLAYERS, resources.find(({ id }) => id === selection.resourceId)?.capacity ?? 0);

  return (
    <Card className="grid gap-4 sm:grid-cols-2 sm:gap-6">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-[#1d3858]">Round Format</legend>
        <div className="grid grid-cols-2 gap-2">
          {Object.values(GOLF_PACKAGES).map(({ holes, durationMinutes }) => (
            <label key={holes}>
              <input type="radio" name="golf-round" className="peer sr-only" checked={selection.holes === holes}
                onChange={() => onChange({ holes })} />
              <span className={choiceStyle}>
                {holes} Holes
                <span className="text-xs font-normal">{durationMinutes / 60} Hours</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-[#1d3858]">Number of Players</legend>
        <div className="grid grid-cols-4 gap-2">
          {playerChoices.map((players) => (
            <label key={players}>
              <input type="radio" name="golf-players" className="peer sr-only"
                aria-label={`${players} ${players === 1 ? "Player" : "Players"}`}
                checked={selection.players === players} disabled={players > maxPlayers}
                onChange={() => onChange({ players })} />
              <span className={choiceStyle}>{players}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {resources.length > 1 && (
        <SelectField label="Simulator bay" value={selection.resourceId}
          options={resources.map(({ id, name }) => ({ value: id, label: name }))}
          onChange={(resourceId) => {
            const capacity = resources.find(({ id }) => id === resourceId)?.capacity;
            if (capacity) onChange({ resourceId, players: Math.min(selection.players, capacity), startAt: "" });
          }}
        />
      )}
    </Card>
  );
}
