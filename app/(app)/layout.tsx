import { Suspense } from "react";
import { SignOut } from "@phosphor-icons/react/dist/ssr";
import { ClaudeUsage } from "@/components/claude-usage";
import { signOut } from "@/app/actions";
import { Brand } from "@/components/brand";
import { NavLinks } from "@/components/nav-links";
import { requireCrmUser } from "@/lib/auth";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { user } = await requireCrmUser();

  return (
    <div className="min-h-[100dvh]">
      <header className="sticky top-0 z-10 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 px-4 md:h-14 md:flex-nowrap md:px-6">
          <div className="flex h-14 items-center">
            <Brand />
          </div>
          {/* Handy: Navigation als eigene, seitlich wischbare Zeile unter dem Logo */}
          <div className="order-last -mx-4 w-[calc(100%+2rem)] border-t border-line px-2 py-1.5 md:order-none md:mx-0 md:w-auto md:border-0 md:p-0">
            <NavLinks />
          </div>
          <div className="ml-auto flex items-center gap-3">
            <div className="hidden xl:block">
              <Suspense fallback={null}>
                <ClaudeUsage />
              </Suspense>
            </div>
            <span className="hidden text-sm text-muted 2xl:inline">{user.email}</span>
            <form action={signOut}>
              <button
                type="submit"
                title={`Abmelden (${user.email ?? ""})`}
                aria-label="Abmelden"
                className="grid size-9 place-items-center rounded-lg text-muted transition hover:bg-bg hover:text-ink"
              >
                <SignOut size={18} aria-hidden />
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 md:px-6 md:py-10">{children}</main>
    </div>
  );
}
