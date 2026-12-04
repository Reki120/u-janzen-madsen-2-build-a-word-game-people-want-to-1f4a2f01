// The letter market: every letter A-Z carries a price from 1 to 9. Prices drift after
// each morph, so the same word ladder pays differently depending on when you trade.
export const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const BASE_PRICE = {
  A: 2, B: 4, C: 4, D: 3, E: 1, F: 5, G: 4, H: 4, I: 2, J: 8, K: 6, L: 3, M: 4,
  N: 2, O: 2, P: 4, Q: 9, R: 2, S: 2, T: 2, U: 3, V: 6, W: 5, X: 8, Y: 5, Z: 9
};

export function makeMarket(rng) {
  const market = {};
  for (const letter of LETTERS) {
    const jitter = Math.floor(rng() * 3) - 1;
    market[letter] = clampPrice(BASE_PRICE[letter] + jitter);
  }
  return market;
}

export function priceOf(market, letter) {
  return market[letter.toUpperCase()] ?? 1;
}

export function shiftMarket(market, tradedLetter, rng) {
  const next = { ...market };
  const traded = tradedLetter.toUpperCase();
  next[traded] = clampPrice(next[traded] + (rng() < 0.5 ? -2 : 2));
  for (let i = 0; i < 4; i++) {
    const letter = LETTERS[Math.floor(rng() * LETTERS.length)];
    next[letter] = clampPrice(next[letter] + (rng() < 0.5 ? -1 : 1));
  }
  return next;
}

export function morphPoints(price, chain) {
  return price * 10 + (chain - 1) * 5;
}

function clampPrice(value) {
  return Math.max(1, Math.min(9, value));
}
