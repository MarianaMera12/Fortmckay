"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, LoaderCircle, LogIn } from "lucide-react";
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
  const submitting = useRef(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const { error } = await createClient().auth.signInWithPassword({ email, password });
      if (!error) {
        router.push("/admin");
        return;
      }
      setError("Incorrect email or password.");
    } catch {
      setError("Could not sign in. Please try again.");
    }
    submitting.current = false;
    setBusy(false);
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

          <div className="relative [&_input]:pr-12">
            <Field
              label="Password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={setPassword}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              title={showPassword ? "Hide password" : "Show password"}
              className="absolute right-1 top-[27px] inline-flex h-10 w-10 items-center justify-center rounded-lg text-black/55 hover:bg-black/5 hover:text-ink"
            >
              {showPassword ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
            </button>
          </div>
        </div>

        {error && <p role="alert" className="mt-3 text-[13.5px] text-danger">{error}</p>}

        <Button type="submit" disabled={busy} className="mt-6 flex w-full items-center justify-center gap-2">
          {busy ? <LoaderCircle size={18} className="motion-safe:animate-spin" aria-hidden /> : <LogIn size={18} aria-hidden />}
          {busy ? "Signing in…" : "Sign in"}
        </Button>
        <p role="status" className="sr-only">{busy && "Signing in…"}</p>
      </form>
    </div>
  );
}
