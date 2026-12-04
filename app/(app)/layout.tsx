import { SignOut } from "@phosphor-icons/react/dist/ssr";
import { signOut } from "@/app/actions";
import { Brand } from "@/components/brand";
import { NavLinks } from "@/components/nav-links";
import { requireCrmUser } from "@/lib/auth";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { user } = await requireCrmUser();

  return (
    <div className="min-h-[100dvh]">
      <header className="sticky top-0 z-10 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4 md:px-6">
          <Brand />
          <NavLinks />
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-sm text-muted sm:inline">{user.email}</span>
            <form action={signOut}>
              <button
                type="submit"
                title="Abmelden"
                aria-label="Abmelden"
                className="grid size-9 place-items-center rounded-lg text-muted transition hover:bg-bg hover:text-ink"
              >
                <SignOut size={18} aria-hidden />
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 md:px-6 md:py-10">{children}</main>
    </div>
  );
}
