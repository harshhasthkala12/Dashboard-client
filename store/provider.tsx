"use client";

import type { ReactNode } from "react";
import { Provider } from "react-redux";
import { AuthSessionProvider } from "@/components/auth/AuthSessionProvider";
import { store } from "./index";

export function ReduxProvider({ children }: { children: ReactNode }) {
  return (
    <Provider store={store}>
      <AuthSessionProvider>{children}</AuthSessionProvider>
    </Provider>
  );
}
