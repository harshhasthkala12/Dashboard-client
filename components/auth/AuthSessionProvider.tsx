
"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/Button";
import { getCurrentAdmin } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { authFailure } from "@/lib/auth/failure";
import { logAuth, newAuthAction } from "@/lib/auth/trace";
import {
  clearStoredAuth,
  getStoredToken,
  setStoredEmail,
} from "@/lib/auth/storage";
import { useAppDispatch } from "@/store/hooks";
import {
  clearCredentials,
  setCredentials,
} from "@/store/slices/authSlice";

type InitializationStatus = "initializing" | "ready" | "error";

const AuthInitializationContext =
  createContext<InitializationStatus | null>(null);

export function useAuthInitialization() {
  const status = useContext(AuthInitializationContext);

  if (!status) {
    throw new Error("AuthSessionProvider is missing.");
  }

  return status;
}

export function AuthSessionProvider({
  children,
}: {
  children: ReactNode;
}) {
  const dispatch = useAppDispatch();

  const [status, setStatus] =
    useState<InitializationStatus>("initializing");

  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const token = getStoredToken();
    const action = newAuthAction(Boolean(token));
    logAuth("auth.session.check.started", action);

    if (!token) {
      dispatch(clearCredentials());
      logAuth("auth.session.check.completed", action, { authenticated: false });
      queueMicrotask(() => setStatus("ready"));
      return;
    }

    const controller = new AbortController();

    getCurrentAdmin(token, controller.signal, action)
      .then((admin) => {
        if (controller.signal.aborted) return;
        setStoredEmail(admin.email);
        dispatch(
          setCredentials({
            accessToken: token,
            email: admin.email,
          })
        );
        setStatus("ready");
        logAuth("auth.session.check.completed", action, { authenticated: true });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        logAuth("auth.session.check.failed", action, authFailure(error));

        if (error instanceof ApiError && error.status === 401) {
          clearStoredAuth("expired_session", action);
          dispatch(clearCredentials());
          setStatus("ready");
          return;
        }

        setStatus("error");
      });

    return () => controller.abort();
  }, [dispatch, retryCount]);

  const handleRetry = () => {
    setStatus("initializing");
    setRetryCount((count) => count + 1);
  };

  const handleLoginAgain = () => {
    clearStoredAuth("session_provider");
    dispatch(clearCredentials());
    window.location.replace("/login");
  };

  if (status !== "ready") {
    return (
      <main className="relative flex min-h-screen items-center justify-center bg-background p-6">
        <div className="w-full max-w-md text-center">
          {status === "error" ? (
            <>
              <p className="text-sm font-medium">
                Unable to verify your session.
              </p>

              <p className="mt-1 text-sm text-muted">
                Your saved session was kept. Check your connection and try
                again.
              </p>

              <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleRetry}
                >
                  Try Again
                </Button>

                <Button
                  type="button"
                  onClick={handleLoginAgain}
                >
                  Log In Again
                </Button>
              </div>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="secondary"
                className="absolute right-6 top-6"
                onClick={handleLoginAgain}
              >
                Log Out
              </Button>

              <p className="text-sm text-muted">
                Checking session...
              </p>
            </>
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
