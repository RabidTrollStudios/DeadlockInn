// Level intro cards: shown when a level opens, like the first page of a comic. Each card says
// who is on shift, what to keep an eye on, and an everyday version of the same trouble. Cards
// describe the problem and never the fix: working that out is the student's job.

export interface IntroCard {
  title: string;
  hazard: string;
  cast: string;
  watch: string[];
  everyday: string;
}

export const INTROS: Record<string, IntroCard> = {
  standoff: {
    title: 'The Standoff',
    hazard: 'Deadlock',
    cast: 'Bolt the bellhop and Sudsy the launderbot share one luggage cart and one service elevator.',
    watch: [
      'Bolt grabs the cart first, then asks for the elevator.',
      'Sudsy grabs the elevator first, then asks for the cart.',
      'Look for two robots each holding what the other needs.',
    ],
    everyday: 'Two people each holding one chopstick, both waiting for the other to hand theirs over.',
  },
  'after-you': {
    title: 'After You!',
    hazard: 'Livelock',
    cast: 'Polly carries pastries to the cafe and Dash carries mugs back, through a corridor one robot wide.',
    watch: [
      'When they meet, both back up to make room. Politely. At the same moment.',
      'Nobody is stuck: they are busy the whole time.',
      'Look for robots moving a lot and getting nowhere.',
    ],
    everyday: 'Two people in a hallway stepping left, then right, then left again to let each other pass.',
  },
  'towel-fight': {
    title: 'Towel Fight',
    hazard: 'Race condition',
    cast: 'Fluffy, Terry and Wooly deliver towels. Every request goes on the job board.',
    watch: [
      'Reading the board takes a moment. Signing up for the job happens after.',
      'Two bots can read the same line before either signs it.',
      'Look for a room that gets its towels twice, and a job that waits.',
    ],
    everyday: 'Two flatmates both see "buy milk" on the fridge list and come home with two cartons.',
  },
  philosophers: {
    title: 'Supply Closet Philosophers',
    hazard: 'Deadlock, three ways',
    cast: 'Linnea, Bubbles and Moppet clean rooms. Each needs two of the linen, the soap and the mop.',
    watch: [
      'Each housekeeper takes their first supply, then waits for their second.',
      'Three robots, three supplies, arranged in a circle.',
      'On some seeds they never collide. On others the closet freezes. Try a few.',
    ],
    everyday: 'The classic: philosophers around a table, one fork between each pair, everyone reaching left first.',
  },
  'vip-lane': {
    title: 'VIP Lane',
    hazard: 'Starvation',
    cast: 'Zippy, Zappy and Zoomy are VIP room-service bots. Sudsy just wants to take the laundry up.',
    watch: [
      'Whoever has the highest priority gets the elevator next, every time.',
      'Nothing is stuck and work keeps getting done.',
      'Look at how long Sudsy has been waiting, and how many times the elevator went to someone else.',
    ],
    everyday: 'A queue where anyone with a gold card walks straight to the front. You do not have a gold card.',
  },
  'grand-opening': {
    title: 'Grand Opening',
    hazard: 'Everything at once',
    cast: 'The whole crew, a full hotel, and a knitting club arriving on one bus at four.',
    watch: [
      'Every robot here has one of the mistakes from the other levels.',
      'Open the Trouble tab as things go wrong, and use Show me to jump back.',
      'Watch the guests too: they notice everything, and they write reviews.',
    ],
    everyday: 'Opening night at any restaurant.',
  },
};

export function introHtml(id: string): string {
  const card = INTROS[id];
  if (!card) return '';
  return `<div class="intro-card" data-testid="intro">
    <div class="intro-head"><b>${card.title}</b><span>${card.hazard}</span></div>
    <p>${card.cast}</p>
    <h4>Keep an eye on</h4>
    <ol>${card.watch.map((w) => `<li>${w}</li>`).join('')}</ol>
    <p class="everyday"><b>In everyday life:</b> ${card.everyday}</p>
    <button class="primary" data-testid="intro-close">Open the doors</button>
  </div>`;
}
