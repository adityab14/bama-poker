export const SUITS = [
  { id: "s", symbol: "♠", name: "Spades", color: "text-slate-900" },
  { id: "h", symbol: "♥", name: "Hearts", color: "text-red-600" },
  { id: "d", symbol: "♦", name: "Diamonds", color: "text-red-600" },
  { id: "c", symbol: "♣", name: "Clubs", color: "text-slate-900" },
];

export const RANKS_STANDARD = [
  { v: 2, label: "2" }, { v: 3, label: "3" }, { v: 4, label: "4" },
  { v: 5, label: "5" }, { v: 6, label: "6" }, { v: 7, label: "7" },
  { v: 8, label: "8" }, { v: 9, label: "9" }, { v: 10, label: "10" },
  { v: 11, label: "J" }, { v: 12, label: "Q" }, { v: 13, label: "K" },
  { v: 14, label: "A" },
];

export function cryptoRandomInt(maxExclusive) {
  if (maxExclusive <= 1) return 0;
  const array = new Uint32Array(1);
  const limit = Math.floor(0xffffffff / maxExclusive) * maxExclusive;
  let rand;
  do {
    window.crypto.getRandomValues(array);
    rand = array[0];
  } while (rand >= limit);
  return rand % maxExclusive;
}

export function createDeck(minRank = 2) {
  const ranks = RANKS_STANDARD.filter((r) => r.v >= minRank);
  const deck = [];
  for (const s of SUITS) {
    for (const r of ranks) {
      deck.push({
        id: `${r.label}${s.id}`,
        rank: r.v,
        label: r.label,
        suit: s.id,
        symbol: s.symbol,
        color: s.color,
      });
    }
  }
  return deck;
}

export function fisherYatesCryptoShuffle(deck) {
  const arr = [...deck];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = cryptoRandomInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export async function computeDeckHash(deck, seedSalt) {
  const payload = `${seedSalt}:${deck.map((c) => c.id).join(",")}`;
  const data = new TextEncoder().encode(payload);
  const hashBuffer = await window.crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
