import { GolfReservationsDashboard } from "@/components/admin/GolfReservationsDashboard";
import { sampleGolfDashboardBookings } from "@/lib/golf-dashboard";

export default function GolfDashboardPage() {
  const today = new Intl.DateTimeFormat("en-CA", {
    dateStyle: "short",
    timeZone: "America/Edmonton",
  }).format(new Date());

  return (
    <GolfReservationsDashboard
      today={today}
      initialBookings={sampleGolfDashboardBookings(today)}
    />
  );
}
