"use client";

import Link from "next/link";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await createClient().auth.updateUser({ password });
    setDone(!error);
    setMsg(error ? error.message : "Password updated.");
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-slate-100">
      <form onSubmit={submit} className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
        <h1 className="text-lg font-semibold">New password · Nuova password · Neues Passwort</h1>
        <input type="password" required minLength={8} autoComplete="new-password" value={password}
          onChange={(e) => setPassword(e.target.value)} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
        <button className="w-full py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-medium">OK</button>
        {msg && <p role="status" className="text-sm">{msg}</p>}
        {done && <Link href="/" className="block text-sm text-indigo-600 underline">DayFlow →</Link>}
      </form>
    </main>
  );
}
