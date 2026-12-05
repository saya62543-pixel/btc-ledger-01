# Strategy: slow EMA-crossover trend follower

## The game

The score is final BTC times (1 − worst drawdown). A bot must therefore do two
things at once: catch sustained moves, and refuse to bleed in choppy or
falling markets. Every order fills at the *next* candle's open with a 0.3%
fee, so a signal must survive a 15-minute lag, and every round trip costs
0.6% of the traded amount.

## The rules

Per asset (ETH, SOL, RAY, each quoted in BTC), on every 15-minute close:

1. **Trend signal — EMA-24 vs EMA-96 of the close** (~6h vs ~24h).
   Buy when the fast EMA is above the slow EMA by more than 0.2%; sell
   everything when it falls below by more than 0.2%. The 0.2% band stops the
   bot flipping on noise. No trade before 96 closes of history: an EMA-96
   seeded on one candle is not a trend.
2. **Confirmation** — a buy also needs the close above the close 96 steps
   ago (a full day of upward drift). The EMA cross alone can fire while the
   ratio is flat over the day, and those entries whipsawed in backtesting.
3. **Size** — 34% of total holdings per asset (three assets ≈ fully
   invested), capped at 95% of the BTC actually on hand, never below the 20%
   minimum trade size.
4. **No stop-loss beyond the signal.** A 3% trailing stop was tested and
   removed: it only added trades and drawdown. The EMA exit is the stop.

The bot keeps its own ledger mirror (BTC balance, quantities, pending
orders), so its sizing and its hold/sell decisions always match the replay:
a buy it cannot afford is never sent, a sell of a position it does not hold
is never sent. Prices are `BigInt` throughout; the EMAs are float64, seeded
on the first close. No randomness, no clock, no network: the same lines
always give the same answers.

## Backtest (practice window, Dec 1–4 2026, 288 steps)

Run through the kit's own `sim/btc-ledger` engine:

| bot | final BTC | score | worst drawdown | trades |
| --- | --- | --- | --- | --- |
| this bot | 1.0619 | 1.0416 | 1.91% | 5 |
| momentum baseline | 0.7880 | 0.6209 | 21.20% | 440 |
| hold baseline | 1.0000 | 1.0000 | 0% | 0 |
| buy & hold everything | 1.0809 | 1.0544 | 2.45% | 3 |

The practice window rose ~7–10% in all three ratios, so buy & hold scores
highest there — but on the same window played in reverse (a simulated
downtrend of the same size), buy & hold scores 0.8216 with a 10.06%
drawdown, while this bot scores 0.9856 with a 0.73% drawdown and 2 trades.
The final window is unseen, so the bot is tuned for both regimes, not for
the practice window's direction: neighbouring parameters (EMA 20/80, 28/112)
score within ~0.01 of it on both windows, so the choice is not a sharp
overfit peak.

## What it does not do

No leverage, no shorting (the protocol has none), no cross-asset hedging,
no volume (the recordings carry none), no external data. It trades at most
a few times per window: in the practice run it entered each asset once and
re-entered RAY once.
