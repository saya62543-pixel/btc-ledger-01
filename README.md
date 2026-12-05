[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/saya62543-pixel/btc-ledger-01/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/saya62543-pixel/btc-ledger-01/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

# BTC Ledger bot — slow EMA trend follower

A paper-trading bot for the make.fun "BTC Ledger: Trade 3 Assets, Keep the
Most BTC" bounty. It trades ETH, SOL and RAY against BTC on 15-minute
candles, starting with 1 paper BTC. See [STRATEGY.md](STRATEGY.md) for how it
decides.

The idea in one line: follow only confirmed multi-hour trends (EMA-24 vs
EMA-96 of the BTC-quoted close, ±0.2% band, plus a full-day momentum
confirmation), size 34% of holdings per asset, and otherwise sit in BTC —
because the score is final BTC times (1 − worst drawdown), avoiding
drawdowns matters as much as gains.

Practice window (Dec 1–4 2026, run through the kit's own engine): final
1.0619 BTC, score 1.0416, worst drawdown 1.91%, 5 trades. The house momentum
baseline scores 0.6209 on the same window (440 trades); hold scores 1.0000.

## Run

```sh
node main.ts
```

Reads candle lines on stdin (`{"asset":"ETH","t":...,"open":"...","high":"...","low":"...","close":"...","volume":"0"}`),
writes one decision per line (`{"action":"hold"}` or
`{"action":"buy","pct":N}` / `{"action":"sell","pct":N}`), exits at end of
input. Node 22, standard library only, no network, deterministic.

## Files

- `main.ts` — the bot (entrypoint).
- `STRATEGY.md` — how it decides, and the backtest numbers.
- `LICENSE` — MIT.

Built for make.fun: https://make.fun/?ref=9s0rhqbz&utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4
