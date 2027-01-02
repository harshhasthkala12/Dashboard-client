"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { clearStoredAuth } from "@/lib/auth/storage";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { clearCredentials } from "@/store/slices/authSlice";
import { Header } from "./Header";
import { Sidebar } from "./Sidebar";

type DashboardShellProps = {
  children: ReactNode;
  title: string;
};

export function DashboardShell({ children, title }: DashboardShellProps) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const email = useAppSelector((state) => state.auth.email);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  function handleLogout() {
    clearStoredAuth("dashboard");
    dispatch(clearCredentials());
    router.replace("/login");
  }

  return (
    <div className="min-h-screen bg-background lg:pl-64">
      <Sidebar
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        onLogout={handleLogout}
      />
      <div className="min-w-0">
        <Header
          title={title}
          email={email}
          onMenuOpen={() => setIsMenuOpen(true)}
          onLogout={handleLogout}
        />
        <main className="p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
