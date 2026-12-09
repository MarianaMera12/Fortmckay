import { GolfReservationsDashboard } from "@/components/admin/GolfReservationsDashboard";
import { golfDate } from "@/lib/golf";

export default function GolfDashboardPage() {
  return <GolfReservationsDashboard today={golfDate.format(new Date())} />;
}
