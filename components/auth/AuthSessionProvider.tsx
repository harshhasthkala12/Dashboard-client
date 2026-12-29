"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { getCurrentAdmin } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { clearStoredAuth, getStoredToken, setStoredEmail } from "@/lib/auth/storage";
import { useAppDispatch } from "@/store/hooks";
import { clearCredentials, setCredentials } from "@/store/slices/authSlice";

type InitializationStatus = "initializing" | "ready" | "error";
const AuthInitializationContext = createContext<InitializationStatus | null>(null);

export function useAuthInitialization() {
  const status = useContext(AuthInitializationContext);
  if (!status) throw new Error("AuthSessionProvider is missing.");
  return status;
}

export function AuthSessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [status, setStatus] = useState<InitializationStatus>("initializing");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      dispatch(clearCredentials());
      queueMicrotask(() => setStatus("ready"));
      return;
    }

    const controller = new AbortController();
    getCurrentAdmin(token, controller.signal)
      .then((admin) => {
        if (controller.signal.aborted) return;
        if (getStoredToken() !== token) {
          setRetryCount((count) => count + 1);
          return;
        }
        setStoredEmail(admin.email);
        dispatch(setCredentials({ accessToken: token, email: admin.email }));
        setStatus("ready");
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (getStoredToken() !== token) {
          setRetryCount((count) => count + 1);
          return;
        }
        if (error instanceof ApiError && error.status === 401) {
          clearStoredAuth();
          dispatch(clearCredentials());
          setStatus("ready");
          return;
        }
        setStatus("error");
      });

    return () => controller.abort();
  }, [dispatch, retryCount]);

  function handleLoginAgain() {
    clearStoredAuth();
    dispatch(clearCredentials());
    setStatus("ready");
    router.replace("/login");
  }

  if (status !== "ready") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="text-center">
          {status === "error" ? (
            <>
              <p className="text-sm font-medium">Unable to verify your session.</p>
              <p className="mt-1 text-sm text-muted">
                Your saved session was kept. Check your connection and try again.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setStatus("initializing");
                    setRetryCount((count) => count + 1);
                  }}
                >
                  Try again
                </Button>
                <Button type="button" onClick={handleLoginAgain}>
                  Login Again
                </Button>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">Checking session...</p>
          )}
        </div>
      </main>
    );
  }

  return (
    <AuthInitializationContext.Provider value={status}>
      {children}
    </AuthInitializationContext.Provider>
  );
}
