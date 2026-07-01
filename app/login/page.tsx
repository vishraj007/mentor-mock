"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiFetch, saveAuth } from "@/lib/api-client";
import { Waveform } from "@/components/Waveform";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Login failed");
      saveAuth(data.token, data.user);
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-6">
      <form onSubmit={onSubmit} className="w-full max-w-sm">
        <Link href="/" className="flex items-center gap-2.5 mb-10 w-fit">
          <Waveform active className="text-amber w-5" />
          <span className="font-display text-base">Interloop</span>
        </Link>

        <h1 className="font-display text-3xl font-semibold mb-8">Welcome back</h1>

        <div className="space-y-5">
          <div>
            <label className="block text-xs font-mono uppercase tracking-wide text-mist2 mb-1.5">
              Email
            </label>
            <input
              type="email"
              required
              className="w-full rounded bg-canvas2 border border-line2 px-3.5 py-2.5 text-mist focus:outline-none focus:border-amber transition-colors"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xs font-mono uppercase tracking-wide text-mist2 mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              className="w-full rounded bg-canvas2 border border-line2 px-3.5 py-2.5 text-mist focus:outline-none focus:border-amber transition-colors"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && <p className="text-sm text-rose">{error}</p>}

          <button
            disabled={loading}
            className="w-full rounded bg-amber text-canvas font-medium py-3 hover:bg-amber2 transition-colors disabled:opacity-50"
          >
            {loading ? "Logging in…" : "Log in"}
          </button>

          <p className="text-sm text-center text-mist2">
            New here?{" "}
            <Link href="/signup" className="text-amber2 font-medium">
              Create an account
            </Link>
          </p>
        </div>
      </form>
    </main>
  );
}
