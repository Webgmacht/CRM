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

// Aufträge aus den Entwürfen (Online-Beauftragung und Freigabe)
export const ORDER_STATUSES = [
  { id: "beauftragt", label: "Beauftragt", tone: "bg-blue-50 text-blue-700 ring-blue-200", hint: "Rechnung senden, dann mit der Umsetzung beginnen" },
  { id: "in_arbeit", label: "In Arbeit", tone: "bg-amber-50 text-amber-800 ring-amber-200", hint: "Website bauen, dann zur Freigabe senden" },
  { id: "zur_freigabe", label: "Zur Freigabe", tone: "bg-violet-50 text-violet-700 ring-violet-200", hint: "Kunde prüft die Website auf seiner Auftragsseite" },
  { id: "freigegeben", label: "Freigegeben", tone: "bg-emerald-50 text-emerald-700 ring-emerald-200", hint: "Website auf der Domain des Kunden aufschalten" },
  { id: "live", label: "Online", tone: "bg-emerald-100 text-emerald-800 ring-emerald-300", hint: "Erledigt" },
  { id: "storniert", label: "Storniert", tone: "bg-zinc-100 text-zinc-600 ring-zinc-200", hint: "" },
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number]["id"];
export const isOrderStatus = (v: unknown): v is OrderStatus => ORDER_STATUSES.some((s) => s.id === v);
export const orderStatusInfo = (id: string) => ORDER_STATUSES.find((s) => s.id === id) ?? ORDER_STATUSES[0];
export const orderStatusUrl = (token: string) => `https://webgmacht.ch/auftrag/${token}`;

export type Order = {
  id: string;
  created_at: string;
  updated_at: string;
  token: string;
  company_id: string | null;
  preview_slug: string | null;
  package: string;
  price_chf: number;
  name: string;
  email: string;
  company: string;
  street: string;
  postal_code: string;
  city: string;
  message: string | null;
  status: OrderStatus;
  invoice_sent_at: string | null;
  paid_at: string | null;
  review_url: string | null;
  approved_at: string | null;
  change_request: string | null;
  change_requested_at: string | null;
  live_url: string | null;
  notified_status: string | null;
  notify_error: string | null;
  notes: string | null;
  is_test: boolean;
};
