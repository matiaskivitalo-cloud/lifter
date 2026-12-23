"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Dumbbell, Lock } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid password.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Connection error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-dvh flex items-center justify-center px-5">
      <div className="w-full max-w-sm bento-card p-6 space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center"
            style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
          >
            <Dumbbell size={28} strokeWidth={2.2} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">LIFTER</h1>
          <p className="text-xs" style={{ color: "var(--muted)" }}>
            Personal Nutrition, RDI &amp; Strength Tracker
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium flex items-center gap-1.5" style={{ color: "var(--muted)" }}>
              <Lock size={13} /> Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password (default: lifter)"
              autoFocus
              required
              className="w-full rounded-xl px-3.5 py-3 text-sm"
            />
          </div>

          {error && (
            <div className="text-xs font-medium" style={{ color: "var(--status-ul)" }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl text-sm font-bold transition-opacity disabled:opacity-60"
            style={{ backgroundColor: "var(--primary)", color: "var(--on-primary)" }}
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>
      </div>
    </div>
  );
}
