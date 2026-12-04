import type { Metadata } from "next";
import { Brand } from "@/components/brand";
import { LoginForm } from "@/components/login-form";
import { card } from "@/components/ui";

export const metadata: Metadata = { title: "Anmelden" };

export default function LoginPage() {
  return (
    <main className="grid min-h-[100dvh] place-items-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Brand href="/login" />
        </div>
        <div className={`${card} p-6 shadow-sm`}>
          <h1 className="text-lg font-semibold tracking-tight">Anmelden</h1>
          <p className="mt-1 mb-6 text-sm text-muted">Zugang nur für das webgmacht.ch Team.</p>
          <LoginForm />
        </div>
      </div>
    </main>
  );
}
