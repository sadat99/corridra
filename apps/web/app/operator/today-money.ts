// Business Overview money (operator v3, OV3-11): the amounts the existing operations dashboard read already gives,
// one line per currency. Nothing is read here and nothing is converted: rows of one currency and one kind are
// added (they are parts of the same filtered set), and no amount of one currency is ever added to another.
// Pure: the route (server) picks the rows, the Today view (client) words them.

export type MoneyCell = { kind: string; currency: string; minor: string };
export type TodayMoney = { corridra: MoneyCell[]; customerTrade: MoneyCell[] };

/** Corridra's own fee records, in the order they are shown. The dashboard's delivery cost is not drawn here. */
export const corridraKinds = [
  ['SERVICE_FEE', 'Earned fee'],
  ['CORRIDRA_INVOICE', 'Invoiced fee'],
  ['CORRIDRA_RECEIPT', 'Collected fee'],
] as const;
/** The customers' own contract, invoice and receipt records, in the order they are shown. */
export const tradeKinds = [
  ['PROPOSAL', 'Proposals'],
  ['COMMITMENT', 'Commitments'],
  ['CONTRACT', 'Recorded contracts'],
  ['INVOICE', 'Invoiced'],
  ['CASH_RECEIPT', 'Reported receipts'],
] as const;

type Row = Record<string, unknown>;
const whole = /^-?\d+$/;

function sum(rows: unknown, kinds: readonly (readonly [string, string])[]): MoneyCell[] {
  if (!Array.isArray(rows)) return [];
  const totals = new Map<string, bigint>();
  for (const row of rows as Row[]) {
    const { kind, currency, observed_minor: minor } = row ?? {};
    if (typeof kind !== 'string' || typeof currency !== 'string') continue;
    if (!kinds.some(([k]) => k === kind)) continue;
    if (typeof minor !== 'string' || !whole.test(minor)) continue;
    const key = `${currency}\u0000${kind}`;
    totals.set(key, (totals.get(key) ?? BigInt(0)) + BigInt(minor));
  }
  return [...totals.entries()]
    .map(([key, total]) => {
      const [currency, kind] = key.split('\u0000') as [string, string];
      return { kind, currency, minor: total.toString() };
    })
    .sort((a, b) => (a.currency === b.currency ? 0 : a.currency < b.currency ? -1 : 1));
}

/**
 * The money of the operations dashboard read, only when that read says the person may see finance (owner or admin).
 * Any other role gets null, so the amounts never leave the server for them. Null as well when the read holds no
 * money row at all: the Today view then draws no block, and a missing record is never shown as zero.
 */
export function pickTodayMoney(dashboard: unknown): TodayMoney | null {
  const read = (dashboard ?? {}) as Row;
  if (read.financeAvailable !== true) return null;
  const corridra = sum(read.corridraMoney, corridraKinds);
  const customerTrade = sum(read.customerTrade, tradeKinds);
  return corridra.length || customerTrade.length ? { corridra, customerTrade } : null;
}

export type MoneyFigure = { kind: string; label: string; minor: string | null };
export type MoneyLine = { currency: string; figures: MoneyFigure[] };

/** One line per currency, currencies sorted by code, every kind of the group present (null when not recorded). */
export function moneyLines(
  cells: readonly MoneyCell[],
  kinds: readonly (readonly [string, string])[],
): MoneyLine[] {
  const currencies = [...new Set(cells.map((cell) => cell.currency))].sort();
  return currencies.map((currency) => ({
    currency,
    figures: kinds.map(([kind, label]) => ({
      kind,
      label,
      minor: cells.find((cell) => cell.currency === currency && cell.kind === kind)?.minor ?? null,
    })),
  }));
}
