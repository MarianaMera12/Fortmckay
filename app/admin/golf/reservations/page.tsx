import { GolfReservationsDashboard } from "@/components/admin/GolfReservationsDashboard";
import { golfDate } from "@/lib/golf";

export default function GolfReservationsPage() {
  return <GolfReservationsDashboard today={golfDate.format(new Date())} showSummary={false} />;
}
