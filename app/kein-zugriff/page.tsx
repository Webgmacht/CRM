import type { Metadata } from "next";
import { signOut } from "@/app/actions";
import { Brand } from "@/components/brand";
import { buttonSecondary, card } from "@/components/ui";

export const metadata: Metadata = { title: "Kein Zugriff" };

export default function KeinZugriffPage() {
  return (
    <main className="grid min-h-[100dvh] place-items-center px-4">
      <div className="w-full max-w-sm text-center">
        <div className="mb-8 flex justify-center">
          <Brand href="/login" />
        </div>
        <div className={`${card} p-6`}>
          <h1 className="text-lg font-semibold tracking-tight">Kein Zugriff</h1>
          <p className="mt-2 text-sm text-muted">
            Ihr Konto ist noch nicht für das CRM freigeschaltet. Bitte wenden Sie sich an den Administrator.
          </p>
          <form action={signOut} className="mt-6">
            <button type="submit" className={`${buttonSecondary} w-full`}>
              Abmelden
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
