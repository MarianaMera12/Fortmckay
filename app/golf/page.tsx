import { PublicHeader } from "@/components/community/PublicHeader";
import { GolfBooking } from "@/components/community/GolfBooking";
import { golfDate } from "@/lib/golf";

export const dynamic = "force-dynamic";

export default function GolfSimulatorPage() {
  return (
    <div className="min-h-screen bg-cream">
      <PublicHeader compact />

      <main className="mx-auto max-w-6xl px-3 py-8 sm:px-6 sm:py-12 md:px-10 lg:px-12">
        <GolfBooking today={golfDate.format(new Date())} />
      </main>
    </div>
  );
}
