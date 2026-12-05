# EVENTIDE — Deep Space Survey

![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)
![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/Freshaaaa/space-eventide/rank.svg)
![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/Freshaaaa/space-eventide/reward.svg)

Entry for [Make the best space exploration game](https://make.fun/c/best-space-exploration-game-20261204-1200) on make.fun.

## The game

You pilot the survey vessel **Eventide** through the uncharted Kestrel system: five worlds, one station, and a belt of old rocks. Scan each world to 100% to survey it, mine the belt for ferrum and ice, refuel at Kestrel Gate, and bring the ship home.

- **3D, real-time** — Three.js, procedural planet textures (no art files), a sun with real light, a ringed gas giant, an asteroid belt, and a chase camera you can orbit.
- **A route is a decision** — thrust burns fuel; the station refuels you, ice refines into fuel, and the emergency reserve only trickles. Going further costs more.
- **Discoveries change the next move** — every surveyed world yields its resource sample; the log records what was found.
- **Feel** — thrust and drift you can see, a scan beam that answers, a discovery that lands with a chime.

## Controls

| Key | Action |
|---|---|
| W / ↑ | thrust |
| S / ↓ | brake |
| A D / ← → | turn |
| Shift | boost (drinks fuel) |
| E (hold) | scan a nearby world |
| F | mine a nearby asteroid |
| T | nav lock to the nearest unsurveyed world |
| G | investigate a nearby anomaly |
| Drag / wheel | orbit camera / zoom |
| P / M / H / U | pause / enlarge map / help / mute |

## Run it

```sh
node serve.ts            # http://localhost:8080/game/index.html
```

Or open `game/index.html` from any static server. The game loads nothing over the network: Three.js is vendored at `game/vendor/three.module.min.js`, all art is procedural, all sound is synthesised.

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```
