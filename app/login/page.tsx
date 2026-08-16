import Image from "next/image";
import { GuestBoundary } from "@/components/auth/GuestBoundary";
import { LoginForm } from "@/components/auth/LoginForm";

export default function LoginPage() {
  return (
    <GuestBoundary>
      <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
        <section className="w-full max-w-sm rounded-lg border border-border bg-surface p-6 sm:p-8">
          <div className="flex flex-col items-center justify-center text-center">
            <Image
              src="/logo-R.png"
              alt=""
              width={36}
              height={36}
              className="size-8 object-contain sm:size-9 xl:size-10"
            />

            <h1 className="text-2xl font-semibold tracking-tight">
              Admin Dashboard
            </h1>

            <p className="mt-1 text-sm text-muted">
              Sign in to continue
            </p>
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
