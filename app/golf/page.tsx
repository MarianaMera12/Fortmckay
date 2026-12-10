import { PublicHeader } from "@/components/community/PublicHeader";
import { GolfBooking } from "@/components/community/GolfBooking";
import { golfDate } from "@/lib/golf";

export const dynamic = "force-dynamic";

export default function GolfSimulatorPage() {
  return (
    <div className="min-h-screen bg-cream">
      <PublicHeader />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <GolfBooking today={golfDate.format(new Date())} />
      </main>
    </div>
  );
}
