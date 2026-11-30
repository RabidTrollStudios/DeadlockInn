# Deadlock Inn: After You!

A cute browser game about **concurrency bugs**. Deadlock Inn is a six-floor hotel run entirely
by small, earnest robots. Every robot follows its own **behavior tree**. The robots share things
a hotel only has one of (the service elevator, the luggage cart, the linen, the soap, the mop,
a service corridor one robot wide), and every shared thing is a lock in disguise.

So the classic threading bugs turn into slapstick:

| Bug | What it looks like in the hotel |
|---|---|
| Deadlock | Bolt holds the cart and waits for the elevator. Sudsy holds the elevator and waits for the cart. Forever. |
| Livelock | Two runners meet in the corridor. "After you!" "No, after YOU!" Both back up, both come forward, again and again. |
| Race condition | Two towel bots read the same job off the board, both sign up for it, and both deliver it. |
| Three-way deadlock | Three housekeepers each grab one supply and wait for the next one around the circle. |
| Starvation | VIP robots always get the elevator first, and Sudsy's laundry never gets done. |

You never steer a robot. You watch, pause, step, and look inside any robot to see which node of
its tree is running and what it is waiting for.

## Running

```
npm install
npm run dev
```

Then open http://localhost:5184.

| Command | What it does |
|---|---|
| `npm test` | Unit tests, no browser needed |
| `npm run test:e2e:update` | Browser tests, generating screenshot baselines for this machine |
| `npm run test:e2e` | Browser tests against existing baselines |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Production build into `dist/` |
| `npm run shift` | Plays every level headlessly over many seeds and reports what went wrong |

`npm run shift` takes `--seeds=20`, `--seed=1` (the first seed), `--scenario=standoff` (one level
only) and `--verbose` (one line per seed).

## The hotel

A cutaway, side view: the lobby floor and five guest floors of five rooms each (rooms 101 to
505). Scroll to move between floors.

- **Lobby floor:** the laundry, the supply closet (linen, soap, mop), the kitchen, the narrow
  **service corridor**, the cafe, the front desk and the **job board**.
- **Service elevator** on the left, for robots only. One robot holds it at a time.
- **Guest lift** on the right. Guests never queue with robots.

Guests check in, wander between their room and the cafe, sleep, watch TV, take baths, ring for
towels and room service, and leave a review on the way out. Their requests go on the job board.

## The levels

| Level | Shows |
|---|---|
| The Standoff | Deadlock: two locks taken in opposite orders |
| After You! | Livelock: two identical, polite back-offs in the corridor |
| Towel Fight | Race condition: look at the board, sign up a moment later |
| Supply Closet Philosophers | Three-way deadlock over three shared supplies |
| VIP Lane | Starvation: priority without limits |
| Grand Opening | The whole crew at once |

## How a tick works

One tick is one game minute.

1. Guests move and ring for things.
2. Robots take turns in a **seeded random order**, each ticking its tree once. This order stands
   in for a thread scheduler.
3. Every robot that said it would step, steps, all at the same time.
4. Waiting robots are handed the things they asked for: highest priority first, then whoever has
   waited longest, then whoever went first this tick.
5. The detectors look for trouble.

Because the scheduler is seeded, the same trees can run cleanly on one seed and get stuck on
another, but a given seed always plays out the same way, tick for tick. The fingerprint in the
top bar changes with every tick and is identical for the same seed and tick.

Any moment can be opened by URL:

```
/?scenario=standoff&seed=1&tick=588&select=r0
```

`select` is `r` plus a robot number or `g` plus a guest number. The page exposes
`window.deadlockInn` (`world()`, `tick()`, `hash()`, `summary()`, `incidents()`, `playing()`,
`goto(tick)`) for tests and the console.

## Behavior trees

Trees are plain JSON. A node has a `kind`, an optional `label`, `children` (composites), `child`
(decorators), and its arguments beside `kind`:

```json
{ "kind": "Sequence", "label": "Carry a guest's bags", "children": [
  { "kind": "ReadBoard", "job": "luggage" },
  { "kind": "TakeJob" },
  { "kind": "WaitFor", "thing": "cart" },
  { "kind": "WalkTo", "to": "cart" }
] }
```

Composites remember which child is running, so a robot carries on where it left off next tick.

| Node | Does |
|---|---|
| `Sequence` | Runs children in order; fails as soon as one fails |
| `Selector` | Tries children in order; succeeds as soon as one succeeds |
| `Repeat` | Runs its child again each time it finishes, at most once per tick (`times` to stop) |
| `Invert` | Swaps success and failure |
| `Succeed` | Succeeds once its child finishes |
| `WalkTo` `to` | Walks along this floor. Places: `elevator`, `laundry`, `closet`, `kitchen`, `cafe`, `desk`, `board`, `cartBay`, `pickup`, `dropoff`, `room`, or a thing (`cart`, `linen`, `soap`, `mop`). In the corridor it waits while the next cell is taken, or with `"ifBlocked": "backUp"` backs up two cells, waits two ticks and tries again |
| `WaitFor` `thing` | Asks for a thing and waits until it is handed over |
| `LetGo` `thing` | Gives it back |
| `RideTo` `floor` | Rides the service elevator to `ground`, `room` (the job's floor) or a number. Only while holding the elevator, from its door |
| `ReadBoard` `job` | Spots the oldest untaken job of a kind. Reading takes a tick |
| `TakeJob` | Signs the robot up for the job it spotted |
| `PickUp` | Collects bags at the desk, towels at the closet, a meal at the kitchen, or laundry from the room |
| `DoJob` | Does the job at its drop-off, carrying everything it needs |
| `Wait` `ticks` | Waits |
| `Say` `text` | Says something |
| `HasJob`, `Holding` `thing` | Conditions |

Jobs: `luggage` (needs the cart), `towels`, `roomService`, `laundry` (needs the cart),
`makeBed` (linen and soap), `scrubBath` (soap and mop), `mopFloor` (mop and linen).

## Detectors

They watch and report; they never fix anything.

- **Deadlock:** a cycle in the wait-for graph. Each waiting robot points at whoever holds what it
  wants (or stands in the corridor cell it needs).
- **Livelock:** a robot keeps moving but hasn't reached anywhere, picked anything up or finished a
  job for 40 ticks.
- **Starvation:** a robot has waited 180 ticks for a thing that was handed to others at least
  3 times meanwhile.
- **Double delivery:** a job done twice.

## Project layout

- `src/sim/`: the simulation, with no browser code. Integers only, seeded random streams stored
  in the world, no wall-clock time.
  `bt.ts` (tree runtime), `actions.ts` (leaves), `world.ts` (the tick, locks, elevator),
  `guests.ts`, `detect.ts`, `hotel.ts` (layout and jobs), `trees.ts`, `scenarios.ts`.
- `src/ui/`: canvas drawing, panels and the page.
- `tests/unit/`, `tests/e2e/`, `scripts/shift.ts`.

## License

MIT. See `LICENSE`.
