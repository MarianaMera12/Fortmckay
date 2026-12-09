import { PublicHeader } from "@/components/community/PublicHeader";
import { PublicSchedule } from "@/components/community/PublicSchedule";

export default function GymSchedulePage() {
  return (
    <div className="min-h-screen bg-cream">
      <PublicHeader showBack />

      <main className="mx-auto max-w-6xl px-5 py-9 sm:px-6">
        <h1 className="text-[30px] font-medium">Weekly class schedule</h1>
        <p className="mt-2 max-w-xl text-base text-black/50">
          Reserve a spot in any class — no account needed. Just your name, phone and email.
        </p>
        <PublicSchedule kind="gym" />
      </main>
    </div>
  );
}
