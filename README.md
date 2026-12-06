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

## The guests

Guests are why the robots have work to do, and they remember everything the robots get wrong.

- **Who comes.** Twelve species (duck, bunny, bear, cat, frog, owl, pig, fox, raccoon, hedgehog,
  sloth, penguin), each with its own pace of life, likes, dislikes, voice and favourite floor. Each
  guest also has a personality (chatty, a foodie, a neat freak, a bookworm...). They come alone, as
  couples or as families with children, for a reason: a business trip, a honeymoon, a birthday, a
  spa break. A booking calendar plans each day's arrivals; Grand Opening also books a conference
  that arrives on one bus.
- **Arriving.** Parties queue at the front desk and check in one at a time. Kept waiting too long,
  some walk out. Owls and cats are moved up high if a room is free; bears and sloths low down.
- **Living.** Needs (hunger, energy, hygiene, fun, company) run down at each species' pace. Guests
  choose what to do by how badly they need it: sleep, nap, TV, books, bubble baths, the minibar,
  yoga, ukulele, phone calls, stargazing, board games, puzzles, the cafe, the lobby piano,
  karaoke, the gift shop. Kids build pillow forts, play tag in the hall and sometimes get lost.
  The inn runs a daily programme (breakfast, morning stretch, cocoa hour, piano night, movie
  night) and the weather changes every day.
- **Asking for things.** A guest who wants a bath in a room with no towels rings for towels; an
  empty minibar means room service; birthday parties order a cake for a set time. Each request
  is a job on the board. Bags wait at the desk until a bellhop brings them up.
- **Each other.** Guests chat in the cafe, become friends and visit each other's rooms. Bears and
  pigs snore through the wall, owls hoot all night, raccoons raid the minibar next door, and cats
  knock towels into the tub (which means more towels).
- **Mood and memory.** Mood comes from needs, minus a grievance for every request still waiting,
  plus surprises. Guests keep a diary: long waits, double deliveries, robot standoffs they walked
  past (with photos), complaints they made at the desk.
- **Reviews.** On the way out, the party writes a review from its most memorable diary moments,
  in its species' voice, and the manager replies. The Daily Squeak reports the day's biggest
  stories.

The **Guests** tab shows the newspaper, a map of all 25 rooms coloured by mood, the arrivals,
mood over the day, and every party. Click a guest to see their needs, mood (and why), diary and
what they are thinking of doing next; click an empty part of a room to inspect the room.

## The levels

| Level | Shows |
|---|---|
| The Standoff | Deadlock: two locks taken in opposite orders |
| After You! | Livelock: two identical, polite back-offs in the corridor |
| Towel Fight | Race condition: look at the board, sign up a moment later |
| Supply Closet Philosophers | Three-way deadlock over three shared supplies |
| VIP Lane | Starvation: priority without limits |
| Grand Opening | The whole crew at once |

## Controls

Each level opens with a card saying who is on shift and what to watch for. Play, step, change
speed, or drag the **timeline** under the hotel to replay the shift to any moment; each coloured
mark on it is an incident, and clicking one jumps there.

| Key | Does |
|---|---|
| Space | Play or pause |
| → or . | Step one tick |
| 1, 2, 3 | Speed 1x, 4x, 16x |
| N, P | Jump to the next or previous trouble |
| ] , [ | Next or previous robot |
| ↑, ↓, Home | Look a floor up or down, or back to the lobby |
| I, G, T, B, V | Inspect, Guests, Trouble, Job board, Reviews |
| R | Restart the level |
| Esc | Close a card, or stop inspecting |
| ? | Show all the shortcuts |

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

`select` is `r` plus a robot number, `g` plus a guest number, or `m` plus a room index (0-24). The page exposes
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
  `detect.ts`, `hotel.ts` (layout and jobs), `trees.ts`, `scenarios.ts`; guests in `guests.ts`
  (parties, the desk, requests), `life.ts` (needs, activities, mood), `species.ts`, `quirks.ts`,
  `social.ts`, `trips.ts` (purposes, weather), `events.ts`, `bookings.ts`, `reviews.ts`, `news.ts`.
- `src/ui/`: canvas drawing (`render.ts`, `guestArt.ts`, `lobbyArt.ts`, `ambience.ts`, `chatter.ts`,
  `canvas.ts`), cards and controls (`intro.ts`, `keys.ts`, `timeline.ts`), panels
  (`panels.ts`, `guestPanels.ts`) and the page (`main.ts`).
- `tests/unit/`, `tests/e2e/`, `scripts/shift.ts`.

## License

MIT. See `LICENSE`.
