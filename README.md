# soccer-game-20261207

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/sbx20100804/soccer-game-20261207/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/sbx20100804/soccer-game-20261207/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**Pocket Soccer** — a 5-a-side arcade football game you can actually play. You (blue) take on the CPU (red) in a two-minute match on a full pitch: dribble, pass, charge up shots, sprint past defenders, and beat a goalkeeper who really tries to save them. Kickoff, goals with a confetti celebration, goal kicks, tackles, and a full-time result screen are all in there, with synthesised whistle, kick and crowd sounds (M to mute).

Controls: WASD / arrow keys to move, hold Space to charge a shot (release to shoot), Z to pass, Shift to sprint, P to pause, R to restart. The ring marks the player you control — it switches to whoever has the ball, or the nearest teammate to a loose one. The CPU dribbles, passes under pressure, shoots in range (and misses sometimes), presses your carrier, and covers its goal.

Built from scratch in plain JavaScript on a canvas — no libraries, no network, no assets to fetch. The match simulation is seeded and deterministic (`?seed=N`, and `?shot=start|play|goal|end` stages the title, mid-match, goal and full-time scenes for screenshots).

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
