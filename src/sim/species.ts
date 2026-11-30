// Who stays at the inn. Every species has its own pace of life: how fast it gets hungry,
// tired, grubby, bored or lonely, what it loves doing, what it can't stand, and how it talks.
// Needs run from 0 (desperate) to 1000 (perfectly content) and drop a little every tick.

export type Need = 'hunger' | 'energy' | 'hygiene' | 'fun' | 'social';
export const NEEDS: Need[] = ['hunger', 'energy', 'hygiene', 'fun', 'social'];
export const FULL = 1000;

export interface Species {
  id: string;
  name: string;
  surnames: string[];
  /** How much each need drops per tick, in thousandths. */
  decay: Record<Need, number>;
  likes: string[];
  dislikes: string[];
  /** Sleeps by day instead of by night. */
  nocturnal: boolean;
  /** Ticks per step when walking. Most walk a cell a tick; some take their time. */
  stride: number;
  /** How often families of this species bring children, in percent. */
  kids: number;
  /** Floors they'd rather be on: high up, near the ground, or anywhere. */
  floors: 'high' | 'low' | 'any';
  hello: string;
  grumble: string;
  cheer: string;
  gasp: string;
  opener: string;
  signoff: string;
  dish: string;
}

export const SPECIES: Record<string, Species> = {
  duck: {
    id: 'duck',
    name: 'duck',
    surnames: ['Quackenbush', 'Puddleby', 'Featherstone', 'Waddlesworth'],
    decay: { hunger: 2, energy: 1, hygiene: 1, fun: 2, social: 2 },
    likes: ['bath', 'cafe', 'chat'],
    dislikes: ['yoga'],
    nocturnal: false,
    stride: 1,
    kids: 60,
    floors: 'low',
    hello: 'Quack! Checking in!',
    grumble: 'Quack. QUACK.',
    cheer: 'Quack quack hooray!',
    gasp: 'Quack?!',
    opener: 'Quack!',
    signoff: 'Waddle on.',
    dish: 'a bowl of pond-weed soup',
  },
  bunny: {
    id: 'bunny',
    name: 'bunny',
    surnames: ['Hopsworth', 'Thumperton', 'Burrowes', 'Fluffington'],
    decay: { hunger: 3, energy: 1, hygiene: 1, fun: 3, social: 2 },
    likes: ['yoga', 'pillowFort', 'snack'],
    dislikes: ['tv'],
    nocturnal: false,
    stride: 1,
    kids: 80,
    floors: 'any',
    hello: 'Hello hello hello!',
    grumble: '*angry thumping*',
    cheer: 'Boing! Lovely!',
    gasp: 'Eep!',
    opener: 'Hop hop!',
    signoff: 'Hoppily yours.',
    dish: 'a carrot salad',
  },
  bear: {
    id: 'bear',
    name: 'bear',
    surnames: ['Grizzlewick', 'Honeypaw', 'Bramblebottom', 'Snorington'],
    decay: { hunger: 4, energy: 2, hygiene: 1, fun: 1, social: 1 },
    likes: ['sleep', 'snack', 'nap'],
    dislikes: ['yoga', 'phone'],
    nocturnal: false,
    stride: 1,
    kids: 40,
    floors: 'low',
    hello: 'Grr-eetings.',
    grumble: 'Grrrrr.',
    cheer: 'Mmm, cozy.',
    gasp: 'Grr?!',
    opener: 'Grumble.',
    signoff: 'Off to hibernate.',
    dish: 'a honey pot the size of a hat',
  },
  cat: {
    id: 'cat',
    name: 'cat',
    surnames: ['Whiskerton', 'Pawsley', 'Mittensby', 'Purrington'],
    decay: { hunger: 2, energy: 2, hygiene: 1, fun: 2, social: 1 },
    likes: ['nap', 'gaze', 'read'],
    dislikes: ['bath', 'chat'],
    nocturnal: false,
    stride: 1,
    kids: 30,
    floors: 'high',
    hello: 'I suppose this will do.',
    grumble: 'Hiss.',
    cheer: 'Purrrr.',
    gasp: 'Mrrow?!',
    opener: 'Acceptable.',
    signoff: 'Nap well.',
    dish: 'a tiny tin of fancy fish',
  },
  frog: {
    id: 'frog',
    name: 'frog',
    surnames: ['Ribbitson', 'Lilypad', 'Croakley', 'Hopplewhite'],
    decay: { hunger: 2, energy: 1, hygiene: 3, fun: 2, social: 2 },
    likes: ['bath', 'guitar', 'gaze'],
    dislikes: ['snack'],
    nocturnal: false,
    stride: 1,
    kids: 90,
    floors: 'low',
    hello: 'Ribbit! Is there a pond?',
    grumble: 'Riiiibbit.',
    cheer: 'Ribbit ribbit!',
    gasp: 'Croak!',
    opener: 'Ribbit.',
    signoff: 'Leap safely.',
    dish: 'a plate of crunchy flies (vegan)',
  },
  owl: {
    id: 'owl',
    name: 'owl',
    surnames: ['Hootington', 'Featherwise', 'Nightingale', 'Plumeworth'],
    decay: { hunger: 2, energy: 2, hygiene: 1, fun: 2, social: 1 },
    likes: ['read', 'postcard', 'piano'],
    dislikes: ['tv'],
    nocturnal: true,
    stride: 1,
    kids: 20,
    floors: 'high',
    hello: 'Whoo is in charge here?',
    grumble: 'Hoo. Hoo. HOO.',
    cheer: 'Hoo-ray!',
    gasp: 'Whoo?!',
    opener: 'Hoo.',
    signoff: 'Wisely yours.',
    dish: 'a midnight mouse-shaped muffin',
  },
  pig: {
    id: 'pig',
    name: 'pig',
    surnames: ['Oinkley', 'Truffleton', 'Snoutworth', 'Porkington'],
    decay: { hunger: 4, energy: 1, hygiene: 1, fun: 2, social: 2 },
    likes: ['snack', 'bath', 'cafe'],
    dislikes: ['yoga'],
    nocturnal: false,
    stride: 1,
    kids: 70,
    floors: 'any',
    hello: 'Oink! What is for dinner?',
    grumble: 'Snort!',
    cheer: 'Oink oink!',
    gasp: 'Squee!',
    opener: 'Oink!',
    signoff: 'Snort snort.',
    dish: 'a truffle pie with extra truffles',
  },
  fox: {
    id: 'fox',
    name: 'fox',
    surnames: ['Foxworthy', 'Redtail', 'Brushwood', 'Sly-Smythe'],
    decay: { hunger: 2, energy: 1, hygiene: 1, fun: 2, social: 3 },
    likes: ['chat', 'phone', 'piano'],
    dislikes: ['nap'],
    nocturnal: false,
    stride: 1,
    kids: 40,
    floors: 'any',
    hello: 'Darling! What a place!',
    grumble: 'Ugh. Honestly.',
    cheer: 'Fabulous!',
    gasp: 'Gasp!',
    opener: 'Darlings,',
    signoff: 'Kisses, F.',
    dish: 'a berry tart, artfully arranged',
  },
  raccoon: {
    id: 'raccoon',
    name: 'raccoon',
    surnames: ['Bandito', 'Trashcanby', 'Ringtail', 'Nibbleworth'],
    decay: { hunger: 3, energy: 1, hygiene: 2, fun: 3, social: 1 },
    likes: ['snack', 'cafe', 'gaze'],
    dislikes: ['bath'],
    nocturnal: true,
    stride: 1,
    kids: 60,
    floors: 'any',
    hello: 'Just looking around. Totally normal.',
    grumble: 'Chitter chitter!',
    cheer: 'Ooh, shiny!',
    gasp: 'Chitter?!',
    opener: 'Psst.',
    signoff: 'I took the soaps.',
    dish: 'a mystery sandwich',
  },
  hedgehog: {
    id: 'hedgehog',
    name: 'hedgehog',
    surnames: ['Prickleton', 'Bristlewood', 'Spinesworth', 'Quillby'],
    decay: { hunger: 2, energy: 2, hygiene: 1, fun: 1, social: 1 },
    likes: ['read', 'postcard', 'nap'],
    dislikes: ['chat', 'phone'],
    nocturnal: false,
    stride: 1,
    kids: 50,
    floors: 'low',
    hello: 'Oh. Hello. Sorry. Hello.',
    grumble: '*curls into a ball*',
    cheer: 'Oh, how nice.',
    gasp: '*hides*',
    opener: 'Ahem.',
    signoff: 'Quietly yours.',
    dish: 'a dainty beetle bake',
  },
  sloth: {
    id: 'sloth',
    name: 'sloth',
    surnames: ['Slowpoke', 'Dozington', 'Hangsworth', 'Lazybones'],
    decay: { hunger: 1, energy: 1, hygiene: 1, fun: 1, social: 1 },
    likes: ['nap', 'sleep', 'gaze'],
    dislikes: ['yoga', 'piano'],
    nocturnal: false,
    stride: 3,
    kids: 20,
    floors: 'low',
    hello: 'Hel... lo...',
    grumble: 'Hmmmm... no.',
    cheer: 'Nice...',
    gasp: 'Oh... my...',
    opener: 'So...',
    signoff: 'Slow... down...',
    dish: 'one leaf, eventually',
  },
  penguin: {
    id: 'penguin',
    name: 'penguin',
    surnames: ['Flipperton', 'Icebottom', 'Waddleby', 'Tuxworth'],
    decay: { hunger: 3, energy: 1, hygiene: 2, fun: 2, social: 3 },
    likes: ['bath', 'chat', 'piano'],
    dislikes: ['nap'],
    nocturnal: false,
    stride: 2,
    kids: 70,
    floors: 'any',
    hello: 'Is it cold in here? Please say yes.',
    grumble: 'Squawk!',
    cheer: 'Splendid! Very chilly!',
    gasp: 'Squaaawk!',
    opener: 'Ahoy.',
    signoff: 'Stay frosty.',
    dish: 'a herring on ice',
  },
};

export const SPECIES_IDS = Object.keys(SPECIES);

export const FIRST_NAMES = [
  'Mabel',
  'Otis',
  'Pip',
  'Gus',
  'Hazel',
  'Waldo',
  'Peaches',
  'Bertie',
  'Noodle',
  'Clementine',
  'Barnaby',
  'Fig',
  'Lulu',
  'Archie',
  'Marigold',
  'Percy',
  'Tilly',
  'Rufus',
  'Daisy',
  'Monty',
];

/** Kids get their own names, all a bit sillier. */
export const KID_NAMES = ['Sprout', 'Bean', 'Button', 'Pickle', 'Twig', 'Muffin', 'Nugget', 'Pebble', 'Jellybean', 'Dot'];

/** A guest's own personality on top of their species: it shifts what they need and enjoy. */
export interface Trait {
  id: string;
  label: string;
  /** Extra drain per tick on top of the species' pace. */
  drain: Partial<Record<Need, number>>;
  likes: string[];
}

export const TRAITS: Record<string, Trait> = {
  chatty: { id: 'chatty', label: 'chatty', drain: { social: 1 }, likes: ['chat', 'phone'] },
  foodie: { id: 'foodie', label: 'a foodie', drain: { hunger: 1 }, likes: ['snack', 'cafe'] },
  neatFreak: { id: 'neatFreak', label: 'a neat freak', drain: { hygiene: 1 }, likes: ['bath'] },
  bookworm: { id: 'bookworm', label: 'a bookworm', drain: {}, likes: ['read', 'postcard'] },
  couchPotato: { id: 'couchPotato', label: 'a couch potato', drain: { energy: 1 }, likes: ['tv', 'nap'] },
  partyAnimal: { id: 'partyAnimal', label: 'a party animal', drain: { fun: 1 }, likes: ['piano', 'chat', 'guitar'] },
  calm: { id: 'calm', label: 'calm', drain: {}, likes: ['yoga', 'gaze'] },
};

export const TRAIT_IDS = Object.keys(TRAITS);

/** Where guests come from, by species. */
export const HOMETOWNS: Record<string, string[]> = {
  duck: ['Puddleton', 'Lower Pondsby', 'Quackwater'],
  bunny: ['Burrowfield', 'Clover Hill', 'Little Warren'],
  bear: ['Honeywood', 'Big Pine', 'Snoozy Hollow'],
  cat: ['Cushion Cove', 'Sunbeam Heights', 'Upper Shelf'],
  frog: ['Lilypad Lake', 'Bogton', 'Ribbit Falls'],
  owl: ['Moonridge', 'Hollow Oak', 'Midnight Mews'],
  pig: ['Trufflebury', 'Mudford', 'Snoutville'],
  fox: ['Foxglove Glen', 'Red Ridge', 'Sly Corners'],
  raccoon: ['Binsworth', 'Alleyway East', 'Lidlock'],
  hedgehog: ['Hedgerow End', 'Quietlane', 'Bramble Bend'],
  sloth: ['Treetop (Eventually)', 'Drowsy Canopy', 'Slow Lane'],
  penguin: ['Iceberg Bay', 'Frostbite Point', 'Chilly Shores'],
};

export const HOBBIES = [
  'collects bottle caps',
  'knits tiny scarves',
  'is training for a marathon (slowly)',
  'writes poems about snacks',
  'builds model elevators',
  'competes in pie-eating',
  'keeps a diary of every cloud',
  'plays the kazoo, badly',
  'birdwatches (owls excluded)',
  'is learning to juggle',
];

/** How each species sums up robot drama it saw. */
export const DRAMA_TAKE: Record<string, string> = {
  duck: 'Quacked with laughter.',
  bunny: 'My ears went straight up!',
  bear: 'Better than hibernating.',
  cat: 'I watched with mild disdain. For an hour.',
  frog: 'Ribbit-ing stuff.',
  owl: 'Fascinating. Who goes first? Whoo indeed.',
  pig: 'Snorted my cocoa.',
  fox: 'Pure theatre, darling.',
  raccoon: 'Used the distraction to take some soaps.',
  hedgehog: 'I hid. Then I peeked. Then I hid again.',
  sloth: 'Still... processing...',
  penguin: 'Cooler than an iceberg.',
};
