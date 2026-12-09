import { PublicHeader } from "@/components/community/PublicHeader";
import { GolfBooking } from "@/components/community/GolfBooking";

export default function GolfSimulatorPage() {
  return (
    <div className="min-h-screen bg-cream">
      <PublicHeader showBack />

      <main className="mx-auto max-w-6xl px-5 py-9 sm:px-6">
        <h1 className="text-[30px] font-medium">Golf simulator</h1>
        <p className="mt-2 max-w-xl text-base text-black/50">
          Up to 4 players per session. A 9-hole round takes 2 hours and an 18-hole
          round takes 4 hours. No account needed — just your name, phone and email.
        </p>
        <GolfBooking />
      </main>
    </div>
  );
}
