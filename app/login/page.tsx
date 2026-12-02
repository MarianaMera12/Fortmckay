"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const { error } = await createClient().auth.signInWithPassword({ email, password });
      if (error) {
        setError("Incorrect email or password.");
        setBusy(false);
        return;
      }
      router.push("/admin");
    } catch {
      setError("Could not sign in. Please try again.");
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-sidebar p-6">
      <form
        onSubmit={submit}
        className="w-full max-w-sm rounded-[18px] bg-white p-8 shadow-xl"
      >
        <p className="font-display text-[19px] tracking-[2.5px]">FORT McKAY</p>
        <p className="mb-6 font-display text-[9.5px] tracking-[3px] text-black/40">
          FIRST NATION · FITNESS CENTRE
        </p>
        <h1 className="mb-5 text-xl font-medium">Staff sign in</h1>

        <div className="flex flex-col gap-3.5">
          <Field label="Email" type="email" value={email} onChange={setEmail} />

          <div className="relative">
            <Field
              label="Password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={setPassword}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="absolute right-3 top-[30px] text-[12px] font-medium text-black/55"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        {error && <p role="alert" className="mt-3 text-[13.5px] text-danger">{error}</p>}

        <Button type="submit" disabled={busy} className="mt-6 flex w-full items-center justify-center gap-2">
          {busy && (
            <span
              aria-hidden="true"
              className="size-4 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin"
            />
          )}
          <span>{busy ? "Signing in…" : "Sign in"}</span>
        </Button>
        <p role="status" className="sr-only">{busy && "Signing in…"}</p>
      </form>
    </div>
  );
}
