type HeaderProps = {
  title: string;
  email: string | null;
  onMenuOpen: () => void;
  onLogout: () => void;
};

export function Header({ title, email, onMenuOpen, onLogout }: HeaderProps) {
  const initials = email?.slice(0, 2).toUpperCase() ?? "AD";

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border bg-surface px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          aria-label="Open navigation"
          className="rounded-md p-2 text-muted transition-colors hover:bg-background hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:hidden"
          onClick={onMenuOpen}
        >
          <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
            <path
              d="M4 7h16M4 12h16M4 17h16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </button>
        <p className="truncate text-sm font-semibold sm:text-base">Admin Panel</p>
      </div>

      <div className="flex items-center gap-3">
        <div className="hidden text-right sm:block">
          <p className="text-sm font-medium">Administrator</p>
          <p className="max-w-48 truncate text-xs text-muted">{email}</p>
        </div>
        <span className="flex size-9 items-center justify-center rounded-full border border-border bg-background text-xs font-semibold">
          {initials}
        </span>
        <button
          type="button"
          className="hidden rounded-md border border-border px-3 py-2 text-sm font-medium transition-colors hover:bg-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:block"
          onClick={onLogout}
        >
          Log out
        </button>
      </div>
    </header>
  );
}
