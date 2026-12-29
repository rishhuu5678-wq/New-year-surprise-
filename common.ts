export type Slot = "rishika" | "milind";
export const SLOTS: Slot[] = ["rishika", "milind"];
export const NAMES: Record<Slot, string> = { rishika: "Rishika", milind: "Milind" };
export const other = (s: Slot): Slot => (s === "rishika" ? "milind" : "rishika");

/** 1 January 2027, 00:00 Asia/Kolkata (UTC+05:30, no DST) == 31 Dec 2026 18:30:00 UTC */
export const TARGET_UTC = Date.UTC(2026, 11, 31, 18, 30, 0);

export interface Appearance {
  skin: string;
  hairStyle: number;
  hairColor: string;
  topStyle: number;
  topColor: string;
  bottomStyle: number;
  bottomColor: string;
  shoeStyle: number;
  shoeColor: string;
  eyeColor: string;
  lipColor: string;
  faceWidth: number;
  eyeSize: number;
  noseSize: number;
  brow: number;
  accessories: number[]; // 0 glasses, 1 earrings, 2 necklace, 3 cap, 4 scarf, 5 headband, 6 watch
  height: number;
}

export const HAIR_STYLES = ["Long Waves", "Bob", "Ponytail", "Bun", "Short Crop", "Quiff", "Curly", "Buzz", "Side Part"];
export const TOP_STYLES = ["Blouse", "T-Shirt", "Hoodie", "Jacket", "Kurta", "Dress", "Shirt"];
export const BOTTOM_STYLES = ["Jeans", "Skirt", "Trousers", "Shorts", "Long Skirt"];
export const SHOE_STYLES = ["Sneakers", "Boots", "Flats", "Heels", "Loafers"];
export const ACCESSORIES = ["Glasses", "Earrings", "Necklace", "Cap", "Scarf", "Headband", "Watch"];
export const OUTFITS: { name: string; set: Partial<Appearance> }[] = [
  { name: "Casual Day", set: { topStyle: 1, bottomStyle: 0, shoeStyle: 0, topColor: "#f4c2d0", bottomColor: "#3b4f7a" } },
  { name: "Date Night", set: { topStyle: 5, bottomStyle: 1, shoeStyle: 3, topColor: "#7a1f3d", bottomColor: "#7a1f3d" } },
  { name: "Cosy Hoodie", set: { topStyle: 2, bottomStyle: 2, shoeStyle: 0, topColor: "#b7a6e6", bottomColor: "#2a2f45" } },
  { name: "Festive Gold", set: { topStyle: 4, bottomStyle: 2, shoeStyle: 4, topColor: "#d9b36a", bottomColor: "#4a1630" } },
  { name: "Smart", set: { topStyle: 6, bottomStyle: 2, shoeStyle: 4, topColor: "#f4ecdc", bottomColor: "#1d2240" } },
];

export const DEFAULT_APP: Record<Slot, Appearance> = {
  rishika: {
    skin: "#e8b796", hairStyle: 0, hairColor: "#2a1812", topStyle: 0, topColor: "#e9a8bd", bottomStyle: 0, bottomColor: "#3b4f7a",
    shoeStyle: 0, shoeColor: "#f4ecdc", eyeColor: "#4a2c1a", lipColor: "#b24a64", faceWidth: 0.96, eyeSize: 1, noseSize: 0.9, brow: 0.9,
    accessories: [1], height: 0.94,
  },
  milind: {
    skin: "#d9a07c", hairStyle: 5, hairColor: "#17110f", topStyle: 6, topColor: "#7f8fc4", bottomStyle: 2, bottomColor: "#242a45",
    shoeStyle: 0, shoeColor: "#2c2430", eyeColor: "#2b1a10", lipColor: "#a4574b", faceWidth: 1.04, eyeSize: 0.95, noseSize: 1.05, brow: 1.15,
    accessories: [], height: 0.99,
  },
};

export interface PlayerNet {
  x: number; y: number; z: number; ry: number;
  anim: string; spd: number; expr: string; ride: string; seat: number;
}

export interface Track { id: string; name: string; mood: string; bpm: number; root: number; scale: number[]; seed: number; color: string }
export const TRACKS: Track[] = [
  { id: "t1", name: "Golden Hour Stroll", mood: "Warm & dreamy", bpm: 92, root: 57, scale: [0, 2, 4, 7, 9], seed: 11, color: "#f2b880" },
  { id: "t2", name: "Lavender Skyline", mood: "Soft lo-fi", bpm: 78, root: 60, scale: [0, 3, 5, 7, 10], seed: 23, color: "#b7a6e6" },
  { id: "t3", name: "Midnight Fountain", mood: "Calm & glassy", bpm: 70, root: 55, scale: [0, 2, 3, 7, 8], seed: 37, color: "#6f8fd8" },
  { id: "t4", name: "Neon Two-Step", mood: "Dance floor", bpm: 122, root: 52, scale: [0, 3, 5, 7, 10], seed: 41, color: "#ff6fb0" },
  { id: "t5", name: "Carousel Lights", mood: "Playful", bpm: 112, root: 62, scale: [0, 2, 4, 7, 9], seed: 59, color: "#ffd27a" },
  { id: "t6", name: "Countdown Glow", mood: "New Year anthem", bpm: 128, root: 57, scale: [0, 2, 4, 5, 7, 9, 11], seed: 73, color: "#ffd98a" },
];

export interface Ev { id: number; t: string; slot?: Slot; a?: string; x?: number; z?: number; n?: number }
export interface ChatMsg { id: number; sender: Slot | "system"; text: string; ts: number }

export interface MusicState { track: number; playing: boolean; startedAt: number; offset: number; volume: number; rev: number; by: string }
export interface ShowState { open: boolean; index: number; playing: boolean; album: string; changedAt: number; rev: number }
export interface RideState { startAt: number; dur: number; riders: Partial<Record<Slot, number>> }
export interface PreviewState { startAt: number; remainingMs: number }
export interface HideState { hider: Slot; seeker: Slot; startAt: number; hideMs: number; endAt: number; found: boolean }

export interface GameView {
  id: string; type: string; status: "playing" | "done"; turn: Slot | null; scores: Record<Slot, number>;
  players: Slot[]; bot: boolean; data: Record<string, any>; msg: string; result: null | { winner: Slot | "draw"; text: string }; rev: number;
}

export interface Shared {
  music: MusicState; show: ShowState; rides: Record<string, RideState>; preview: PreviewState | null;
  game: GameView | null; stars: string[]; gifts: string[]; secrets: string[]; ducks: number;
  scores: Record<string, Partial<Record<Slot, number>>>; achievements: string[]; hide: HideState | null; photoRev: number;
}

export interface PhotoMeta { id: number; album: string; caption: string; takenOn: string; owner: Slot; width: number; height: number; inFinale: number; createdAt: number }

export interface SyncResponse {
  now: number; you: Slot; code: string;
  players: Partial<Record<Slot, { online: boolean; net: PlayerNet | null; app: Appearance; lastSeen: number; hidden?: boolean }>>;
  shared: Shared; chat: ChatMsg[]; events: Ev[]; chatId: number; evId: number;
}

// ---------- content ----------
export const TRIVIA: { q: string; o: string[]; a: number }[] = [
  { q: "Which planet is known as the Red Planet?", o: ["Venus", "Mars", "Jupiter", "Mercury"], a: 1 },
  { q: "How many colours are in a rainbow?", o: ["5", "6", "7", "8"], a: 2 },
  { q: "Which is the largest ocean on Earth?", o: ["Atlantic", "Indian", "Arctic", "Pacific"], a: 3 },
  { q: "What is the capital of Japan?", o: ["Osaka", "Kyoto", "Tokyo", "Nagoya"], a: 2 },
  { q: "Which gas do plants absorb from the air?", o: ["Oxygen", "Carbon dioxide", "Nitrogen", "Helium"], a: 1 },
  { q: "How many strings does a standard guitar have?", o: ["4", "5", "6", "7"], a: 2 },
  { q: "Which festival is known as the Festival of Lights in India?", o: ["Holi", "Diwali", "Navratri", "Onam"], a: 1 },
  { q: "What is the tallest animal in the world?", o: ["Elephant", "Giraffe", "Camel", "Ostrich"], a: 1 },
  { q: "Which month has the fewest days?", o: ["January", "February", "April", "June"], a: 1 },
  { q: "What is the hardest natural substance?", o: ["Gold", "Iron", "Diamond", "Quartz"], a: 2 },
  { q: "Which instrument has black and white keys?", o: ["Violin", "Piano", "Flute", "Drum"], a: 1 },
  { q: "How many hours are in a day?", o: ["12", "24", "36", "48"], a: 1 },
  { q: "Which planet has prominent rings?", o: ["Saturn", "Mars", "Earth", "Neptune"], a: 0 },
  { q: "What do bees make?", o: ["Silk", "Honey", "Milk", "Wax paper"], a: 1 },
  { q: "Which country gifted the Statue of Liberty to the USA?", o: ["Spain", "Italy", "France", "UK"], a: 2 },
  { q: "What is H2O commonly called?", o: ["Salt", "Water", "Acid", "Air"], a: 1 },
];

export const KNOWS: { q: string; o: string[] }[] = [
  { q: "favourite way to spend a weekend?", o: ["Cosy at home", "Exploring outdoors", "Meeting friends", "Travelling"] },
  { q: "favourite kind of food?", o: ["Street food", "Home-cooked", "Desserts", "Fine dining"] },
  { q: "dream holiday?", o: ["Beach", "Mountains", "Big city", "Countryside"] },
  { q: "favourite time of day?", o: ["Sunrise", "Afternoon", "Sunset", "Late night"] },
  { q: "ideal movie night?", o: ["Romance", "Comedy", "Thriller", "Animation"] },
  { q: "go-to way to relax?", o: ["Music", "Sleeping", "Reading", "A long walk"] },
  { q: "favourite season?", o: ["Summer", "Monsoon", "Winter", "Spring"] },
  { q: "favourite drink?", o: ["Tea", "Coffee", "Cold coffee", "Juice"] },
];

export const WORDS = ["garden", "fountain", "sunset", "lantern", "balloon", "popcorn", "carousel", "fireworks", "blossom", "starlight", "rainbow", "picnic", "melody", "journey", "lighthouse", "chocolate"];
export const DRAW_WORDS = ["heart", "house", "flower", "sun", "cat", "tree", "star", "cake", "umbrella", "boat", "balloon", "moon", "fish", "butterfly", "car", "ice cream"];
export const RIDDLES: { q: string; a: string[] }[] = [
  { q: "I have keys but no locks, space but no room. What am I?", a: ["keyboard", "a keyboard"] },
  { q: "The more you take, the more you leave behind. What am I?", a: ["footsteps", "steps"] },
  { q: "I fall but never break; I break but never fall. What are we?", a: ["night and day", "day and night", "night day", "daybreak"] },
  { q: "What has hands but cannot clap?", a: ["clock", "a clock"] },
  { q: "I'm light as a feather, yet the strongest person can't hold me for long. What am I?", a: ["breath", "your breath", "a breath"] },
];

export const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
