// BTC Ledger bot: slow EMA-crossover trend follower on BTC-quoted ratios.
//
// The idea: the score is final BTC times (1 - worst drawdown), so a bot must
// capture sustained moves while refusing to bleed in choppy or falling
// markets. This bot watches each asset's BTC-quoted close, follows only
// confirmed multi-hour trends, and otherwise sits in BTC.
//
//   - Signal: EMA-24 vs EMA-96 of the close (15-minute candles: ~6h vs 24h).
//     Buy when the fast EMA sits above the slow EMA by more than 0.2%; sell
//     everything when it falls below by more than 0.2%. The band stops the
//     bot flipping on noise. No trade before 96 closes of history: an EMA-96
//     seeded on one candle is not a trend.
//   - Size: 34% of total holdings per asset (three assets, about fully
//     invested), capped at 95% of the BTC actually on hand, never below the
//     20% minimum trade size.
//   - Confirmation: a buy also needs the close above the close 96 steps ago
//     (a full day): the EMA cross alone can fire while the ratio is still
//     flat over the day, and those entries whipsawed in backtesting.
//   - Fills lag one step (an order fills at the next candle's open), so the
//     signal must survive a 15-minute lag: a 24-hour slow line does.
//
// The bot keeps its own ledger mirror (BTC balance, quantities, pending
// orders) so its sizing and its hold/sell decisions always match the replay:
// a buy it cannot afford is never sent, a sell of a position it does not hold
// is never sent. Prices are BigInt throughout; the EMAs are float64, seeded
// on the first close, exactly as backtested. No randomness, no clock, no
// network: the same lines always give the same answers.
//
// Laid out like the kit's baselines: the grader runs `node /bot/main.ts`
// with this directory mounted at /bot. One file, no import, erasable
// TypeScript (node 22 runs it as it is). Lines are split on "\n" alone;
// every line read is answered, an empty one or one it cannot read with a hold.

const STEP_MS = 15 * 60_000;
const PBTC_PER_BTC = 1_000_000_000_000n;
const QTY_PER_UNIT = 1_000_000_000_000n;
const FAST_N = 24;
const SLOW_N = 96;
const EPS_NUM = 1002; // buy above slow * 1.002, sell below slow * 0.998
const EPS_DEN = 1000;
const BUY_PCT = 34;
const MIN_PCT = 20;
const HOLD = { action: 'hold' } as const;

interface AssetView {
  closes: number[];
  emaFast: number | null;
  emaSlow: number | null;
  qty: bigint;
  latest: bigint;
  pending: { side: 'buy' | 'sell'; amount: bigint; t: number } | null;
}

const views = new Map<string, AssetView>();
let btc = PBTC_PER_BTC;

function view(asset: string): AssetView {
  let v = views.get(asset);
  if (v === undefined) views.set(asset, (v = { closes: [], emaFast: null, emaSlow: null, qty: 0n, latest: 0n, pending: null }));
  return v;
}

/** Total holdings: BTC plus every position at its latest close, no fee. */
function equity(): bigint {
  let e = btc;
  for (const v of views.values()) if (v.qty > 0n) e += (v.qty * v.latest) / QTY_PER_UNIT;
  return e;
}

function ema(prev: number | null, x: number, n: number): number {
  const k = 2 / (n + 1);
  return prev === null ? x : prev + k * (x - prev);
}

async function* stdinLines(): AsyncGenerator<string> {
  let rest: Buffer = Buffer.alloc(0);
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    rest = rest.length === 0 ? chunk : Buffer.concat([rest, chunk]);
    for (let nl = rest.indexOf(0x0a); nl !== -1; nl = rest.indexOf(0x0a)) {
      yield rest.subarray(0, nl).toString('utf8');
      rest = rest.subarray(nl + 1);
    }
  }
  if (rest.length > 0) yield rest.toString('utf8');
}

/**
 * Settle the pending order for this asset, if the order decided on its last
 * line filled at this candle's open (this is the very next step), or was
 * rejected for no candle (a later close). Mirrors the replay exactly.
 */
function settle(v: AssetView, t: number, open: bigint): void {
  const p = v.pending;
  v.pending = null;
  if (p === null) return;
  if (t !== p.t + STEP_MS) return; // no candle at the next step: rejected
  if (p.side === 'buy') {
    const afterFee = (p.amount * 9970n) / 10000n;
    const q = (afterFee * QTY_PER_UNIT) / open;
    if (q === 0n) return; // zero_qty: takes no BTC
    btc -= p.amount;
    v.qty += q;
  } else {
    const gross = (p.amount * open) / QTY_PER_UNIT;
    btc += (gross * 9970n) / 10000n;
    v.qty -= p.amount;
  }
}

function decide(line: string): object {
  let c: { asset?: unknown; t?: unknown; open?: unknown; close?: unknown };
  try {
    c = JSON.parse(line);
  } catch {
    return HOLD;
  }
  if (c === null || typeof c !== 'object') return HOLD;
  const { asset, t, open, close } = c;
  if (typeof asset !== 'string' || !Number.isSafeInteger(t) || typeof open !== 'string' || typeof close !== 'string' || !/^[0-9]{1,20}$/.test(open) || !/^[0-9]{1,20}$/.test(close)) return HOLD;
  const v = view(asset as string);
  const o = BigInt(open as string);
  const k = BigInt(close as string);
  settle(v, t as number, o);
  v.latest = k;
  const price = Number(k);
  v.closes.push(price);
  v.emaFast = ema(v.emaFast, price, FAST_N);
  v.emaSlow = ema(v.emaSlow, price, SLOW_N);
  const held = v.qty > 0n;
  const fast = v.emaFast;
  const slow = v.emaSlow;
  if (held) {
    // Trend down past the band: sell everything (100% of holdings at the
    // latest close, or the whole position when that is as much or more).
    if (fast * EPS_DEN < slow * (EPS_DEN - (EPS_NUM - EPS_DEN))) {
      const e = equity();
      const q = (e * QTY_PER_UNIT) / k;
      const amount = q >= v.qty ? v.qty : q;
      if (amount <= 0n) return HOLD;
      v.pending = { side: 'sell', t: t as number, amount };
      return { action: 'sell', pct: 100 };
    }
    return HOLD;
  }
  // Not held: buy on a confirmed uptrend past the band, with the close also
  // above the close 96 steps ago (a full day of upward drift).
  if (v.closes.length < SLOW_N) return HOLD;
  if (fast * EPS_DEN > slow * EPS_NUM && (v.closes.length <= 96 || price > v.closes[v.closes.length - 1 - 96])) {
    const e = equity();
    const maxPct = Number((95n * btc) / e);
    const pct = Math.min(BUY_PCT, maxPct);
    if (pct < MIN_PCT) return HOLD;
    const want = (e * BigInt(pct)) / 100n;
    const waiting = [...views.values()].reduce((s, x) => (x.pending !== null && x.pending.side === 'buy' ? s + x.pending.amount : s), 0n);
    if (want > btc - waiting) return HOLD;
    v.pending = { side: 'buy', t: t as number, amount: want };
    return { action: 'buy', pct };
  }
  return HOLD;
}

for await (const line of stdinLines()) {
  if (!process.stdout.write(`${JSON.stringify(decide(line))}\n`)) await new Promise<void>((resolve) => process.stdout.once('drain', resolve));
}
