import { GuestBoundary } from "@/components/auth/GuestBoundary";
import { LoginForm } from "@/components/auth/LoginForm";

export default function LoginPage() {
  return (
    <GuestBoundary>
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <section className="w-full max-w-sm rounded-lg border border-border bg-surface p-6 sm:p-8">
        <div className="mb-7">
          <div className="mb-4 flex size-10 items-center justify-center rounded-md bg-primary text-sm font-bold text-white">
            AD
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Admin Login</h1>
          <p className="mt-1 text-sm text-muted">Sign in to continue</p>
        </div>

        <LoginForm />

        <p className="mt-6 text-center text-xs leading-5 text-muted">
          Access is limited to authorized administrators.
        </p>
      </section>
    </main>
    </GuestBoundary>
  );
}
