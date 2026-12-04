import Image from "next/image";
import Link from "next/link";

export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5" aria-label="webgmacht.ch CRM Übersicht">
      <Image src="/logo.png" alt="" width={689} height={370} priority sizes="48px" className="h-6 w-auto" />
      <span className="text-[1.05rem] font-semibold tracking-tight text-ink">
        webgmacht<span className="text-brand">.</span>ch
      </span>
      <span className="rounded-md bg-brand-soft px-1.5 py-0.5 text-[11px] font-semibold text-brand-strong">CRM</span>
    </Link>
  );
}
