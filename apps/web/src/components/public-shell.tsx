import Link from "next/link";
import { Video } from "lucide-react";

/** Minimal chrome for pages visitors can open without signing in (/u, /share). */
export function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="border-b">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-8 py-3">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Video className="size-4" />
            </span>
            <span className="font-semibold">Sales Roleplay</span>
          </Link>
          <Link href="/sign-up" className="text-sm text-muted-foreground hover:text-foreground">
            Practice your own reps →
          </Link>
        </div>
      </header>
      <main>{children}</main>
    </div>
  );
}
