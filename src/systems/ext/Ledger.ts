import { isObj } from './ItemBag';

/**
 * The Daily Report's ledger (GDD 21 §21.11). Every balance change is summed (`net`); known
 * flows are booked to a category when the game reports them. What is left unexplained goes to
 * "other", so the categories always add up to the real change of the balance.
 */
export type IncomeCat = 'stall' | 'wholesale' | 'orders' | 'trade' | 'rewards' | 'treasure' | 'other';
export type ExpenseCat = 'fuel' | 'upkeep' | 'wages' | 'construction' | 'purchases' | 'crafting' | 'repairs' | 'other';
export const INCOME_CATS: readonly IncomeCat[] = ['stall', 'wholesale', 'orders', 'trade', 'rewards', 'treasure', 'other'];
export const EXPENSE_CATS: readonly ExpenseCat[] = ['fuel', 'upkeep', 'wages', 'construction', 'purchases', 'crafting', 'repairs', 'other'];

export interface DayReport {
  readonly day: number;
  readonly income: Readonly<Record<IncomeCat, number>>;
  readonly expense: Readonly<Record<ExpenseCat, number>>;
  readonly net: number;
  readonly fish: number;
  readonly trips: number;
  readonly finds: number;
  /** Upkeep and wages the night could not pay (no debt, GDD 05 §7.6). */
  readonly unpaid: number;
  readonly balance: number;
}

export interface LedgerSave {
  readonly day: number;
  readonly net: number;
  readonly income: Readonly<Record<string, number>>;
  readonly expense: Readonly<Record<string, number>>;
  readonly fish: number;
  readonly trips: number;
  readonly finds: number;
  readonly unpaid: number;
  readonly history: readonly DayReport[];
}

const zeroIncome = (): Record<IncomeCat, number> => Object.fromEntries(INCOME_CATS.map((c) => [c, 0])) as Record<IncomeCat, number>;
const zeroExpense = (): Record<ExpenseCat, number> => Object.fromEntries(EXPENSE_CATS.map((c) => [c, 0])) as Record<ExpenseCat, number>;

export const HISTORY_DAYS = 7;

export class Ledger {
  private day = 1;
  private net = 0;
  private income = zeroIncome();
  private expense = zeroExpense();
  private fish = 0;
  private trips = 0;
  private finds = 0;
  private unpaid = 0;
  private hist: DayReport[] = [];
  private changes = 0;

  get version(): number {
    return this.changes;
  }

  get history(): readonly DayReport[] {
    return this.hist;
  }

  /** Every change of the balance (EconomySystem.onChange). */
  balanceChanged(delta: number): void {
    if (Number.isFinite(delta)) {
      this.net += delta;
      this.changes++;
    }
  }

  earn(cat: IncomeCat, amount: number): void {
    if (amount > 0) {
      this.income[cat] += amount;
      this.changes++;
    }
  }

  spend(cat: ExpenseCat, amount: number): void {
    if (amount > 0) {
      this.expense[cat] += amount;
      this.changes++;
    }
  }

  count(what: 'fish' | 'trips' | 'finds', n = 1): void {
    this[what] += n;
    this.changes++;
  }

  addUnpaid(n: number): void {
    if (n > 0) this.unpaid += n;
  }

  /** The report so far, with the unexplained remainder booked to "other". */
  current(balance: number): DayReport {
    const income = { ...this.income };
    const expense = { ...this.expense };
    const booked = INCOME_CATS.reduce((s, c) => s + income[c], 0) - EXPENSE_CATS.reduce((s, c) => s + expense[c], 0);
    const rest = this.net - booked;
    if (rest > 0) income.other += rest;
    else if (rest < 0) expense.other += -rest;
    return { day: this.day, income, expense, net: this.net, fish: this.fish, trips: this.trips, finds: this.finds, unpaid: this.unpaid, balance };
  }

  /** Closes the day (22:00): the report goes to the history, the next day starts empty. */
  close(balance: number, nextDay: number): DayReport {
    const report = this.current(balance);
    this.hist = [...this.hist, report].slice(-HISTORY_DAYS);
    this.day = nextDay;
    this.net = 0;
    this.income = zeroIncome();
    this.expense = zeroExpense();
    this.fish = 0;
    this.trips = 0;
    this.finds = 0;
    this.unpaid = 0;
    this.changes++;
    return report;
  }

  snapshot(): LedgerSave {
    return { day: this.day, net: this.net, income: { ...this.income }, expense: { ...this.expense }, fish: this.fish, trips: this.trips, finds: this.finds, unpaid: this.unpaid, history: this.hist };
  }

  restore(save: unknown): void {
    const num = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);
    if (!isObj(save)) return;
    this.day = Math.max(1, Math.floor(num(save.day, 1)));
    this.net = num(save.net);
    this.income = zeroIncome();
    this.expense = zeroExpense();
    if (isObj(save.income)) for (const c of INCOME_CATS) this.income[c] = Math.max(0, num(save.income[c]));
    if (isObj(save.expense)) for (const c of EXPENSE_CATS) this.expense[c] = Math.max(0, num(save.expense[c]));
    this.fish = num(save.fish);
    this.trips = num(save.trips);
    this.finds = num(save.finds);
    this.unpaid = num(save.unpaid);
    this.hist = Array.isArray(save.history) ? (save.history.filter((r) => isObj(r) && isObj(r.income) && isObj(r.expense)) as DayReport[]).slice(-HISTORY_DAYS) : [];
    this.changes++;
  }
}
