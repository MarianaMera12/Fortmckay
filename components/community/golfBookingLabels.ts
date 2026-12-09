import { GOLF_PACKAGES, type GolfRound } from "@/lib/golf";

const dateLabel = new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeZone: "UTC" });

export function golfBookingDateLabel(date: string) {
  return dateLabel.format(new Date(`${date}T00:00:00Z`));
}

export function golfPlayerLabel(players: number) {
  return `${players} ${players === 1 ? "player" : "players"}`;
}

export function golfSessionLabel(holes: GolfRound) {
  return `${holes} holes · ${GOLF_PACKAGES[holes].durationMinutes / 60} hours`;
}
