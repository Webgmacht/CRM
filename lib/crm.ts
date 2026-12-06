export const STATUSES = [
  { id: "neu", label: "Neu", tone: "bg-blue-50 text-blue-700 ring-blue-200" },
  { id: "kontaktiert", label: "Kontaktiert", tone: "bg-amber-50 text-amber-800 ring-amber-200" },
  { id: "offerte", label: "Offerte gesendet", tone: "bg-violet-50 text-violet-700 ring-violet-200" },
  { id: "gewonnen", label: "Gewonnen", tone: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  { id: "verloren", label: "Verloren", tone: "bg-zinc-100 text-zinc-600 ring-zinc-200" },
] as const;

export type Status = (typeof STATUSES)[number]["id"];

export const isStatus = (v: unknown): v is Status => STATUSES.some((s) => s.id === v);

export const statusInfo = (id: string) => STATUSES.find((s) => s.id === id) ?? STATUSES[0];

export const PACKAGES: Record<string, { label: string; price: number }> = {
  starter: { label: "Starter", price: 990 },
  professional: { label: "Professional", price: 1490 },
  premium: { label: "Premium", price: 1990 },
};

export type ContactRequest = {
  id: string;
  created_at: string;
  updated_at: string;
  name: string;
  email: string;
  company: string | null;
  package: string | null;
  message: string;
  status: Status;
  notes: string | null;
  /** website = Popup auf webgmacht.ch, entwurf = Offertformular auf einem Entwurf */
  source: string;
};

const chf = new Intl.NumberFormat("de-CH", { style: "currency", currency: "CHF", maximumFractionDigits: 0 });
export const formatChf = (n: number) => chf.format(n);

const dateTime = new Intl.DateTimeFormat("de-CH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Zurich",
});
export const formatDate = (iso: string) => dateTime.format(new Date(iso));
