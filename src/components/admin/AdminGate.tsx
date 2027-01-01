"use client";

import { LockKeyhole, LogOut, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";

interface SessionState { configured: boolean; authenticated: boolean }

export function AdminGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionState | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/session", { cache: "no-store" });
      setSession((await response.json()) as SessionState);
    } catch { setError("Could not check the admin session. Refresh this page to retry."); }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch the current server session after mount
    void refresh();
  }, [refresh]);

  const signIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError(null);
    try {
      const response = await fetch("/api/admin/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
      const payload = await response.json() as { authenticated?: boolean; error?: string };
      if (!response.ok || !payload.authenticated) throw new Error(payload.error ?? "Sign-in failed.");
      setSession({ configured: true, authenticated: true }); setPassword("");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Sign-in failed."); }
    finally { setBusy(false); }
  };

  const signOut = async () => {
    await fetch("/api/admin/session", { method: "DELETE" });
    setSession((current) => current ? { ...current, authenticated: false } : null);
  };

  if (!session) return <div className="container-page py-12"><div className="panel mx-auto max-w-md p-6 text-sm text-mist-300">Checking admin access…</div></div>;
  if (!session.configured) return <div className="container-page py-10"><section className="panel mx-auto max-w-xl p-6 sm:p-8"><span className="grid h-11 w-11 place-items-center rounded-2xl border border-amber-300/25 bg-amber-300/10 text-amber-200"><LockKeyhole className="h-5 w-5" /></span><h1 className="font-display mt-4 text-2xl font-semibold text-white">Admin access needs setup</h1><p className="mt-2 text-sm leading-relaxed text-mist-300">Set <code>ADMIN_PASSWORD</code> and a random <code>ADMIN_SESSION_SECRET</code> of at least 32 characters in your server environment, then restart CAMPUSLY. The campus editor stays locked until both are configured.</p></section></div>;
  if (!session.authenticated) return <div className="container-page py-10"><section className="panel mx-auto max-w-md p-6 sm:p-8"><span className="grid h-11 w-11 place-items-center rounded-2xl border border-sky-300/25 bg-sky-400/10 text-sky-200"><LockKeyhole className="h-5 w-5" /></span><p className="eyebrow mt-4"><ShieldCheck className="h-3.5 w-3.5" /> Protected mapping console</p><h1 className="font-display mt-2 text-2xl font-semibold text-white">Admin sign in</h1><form onSubmit={signIn} className="mt-5 space-y-3"><label className="label" htmlFor="admin-password">Password</label><input autoComplete="current-password" id="admin-password" type="password" required minLength={8} maxLength={512} value={password} onChange={(event) => setPassword(event.target.value)} className="input" placeholder="Admin password" />{error ? <p className="text-sm text-rose-200" role="alert">{error}</p> : null}<button className="btn-primary w-full" type="submit" disabled={busy}>{busy ? "Signing in…" : "Unlock admin console"}</button></form></section></div>;
  return <><div className="container-page pt-4"><div className="flex justify-end"><button type="button" onClick={() => void signOut()} className="btn-ghost px-3 py-2 text-xs"><LogOut className="h-3.5 w-3.5" /> Sign out</button></div></div>{children}</>;
}
