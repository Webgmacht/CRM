export const card = "rounded-2xl border border-line bg-surface";

export const button =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60";

export const buttonPrimary = `${button} bg-brand text-white hover:bg-brand-strong`;
export const buttonSecondary = `${button} border border-line bg-surface text-ink hover:bg-bg`;
export const buttonDanger = `${button} border border-red-200 bg-surface text-red-700 hover:bg-red-50`;

export const input =
  "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/15";
