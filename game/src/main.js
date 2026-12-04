// Morph Market game flow: start screen, one-letter morphs against a drifting letter
// market, scoring with a chain bonus, a 90-second clock, and the market-closed screen.
import { WORDS, isWord, morphDistance } from "./words.js";
import { LETTERS, makeMarket, priceOf, shiftMarket, morphPoints } from "./market.js";

const ROUND_SECONDS = 90;
const SEED_COST = 20;
const START_WORD = "word";

const tilesEl = document.getElementById("tiles");
const chipsEl = document.getElementById("chips");
const feedbackEl = document.getElementById("feedback");
const inputEl = document.getElementById("wordInput");
const scoreEl = document.getElementById("scoreValue");
const timeEl = document.getElementById("timeValue");
const chainEl = document.getElementById("chainValue");
const trailEl = document.getElementById("chainTrail");

let rng = Math.random;
let market = makeMarket(rng);
let currentWord = START_WORD;
let usedWords = new Set([START_WORD]);
let trail = [START_WORD];
let score = 0;
let chain = 0;
let bestChain = 0;
let morphs = 0;
let secondsLeft = ROUND_SECONDS;
let timerId = null;
let playing = false;
let selectedTile = 0;
let soundOn = true;
let audioCtx = null;

function seededRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function beep(frequency, seconds) {
  if (!soundOn) return;
  try {
    audioCtx = audioCtx || new AudioContext();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + seconds);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + seconds);
  } catch (err) {
    soundOn = false;
  }
}

function renderTiles(changedIndex) {
  tilesEl.innerHTML = "";
  currentWord.toUpperCase().split("").forEach((letter, index) => {
    const tile = document.createElement("div");
    tile.className = "tile" + (index === selectedTile ? " selected" : "") + (index === changedIndex ? " changed" : "");
    tile.textContent = letter;
    tile.addEventListener("click", () => {
      selectedTile = index;
      renderTiles(-1);
      inputEl.focus();
    });
    tilesEl.appendChild(tile);
  });
}

function renderMarket() {
  chipsEl.innerHTML = "";
  for (const letter of LETTERS) {
    const price = priceOf(market, letter);
    const chip = document.createElement("div");
    chip.className = "chip" + (price >= 8 ? " hot" : "");
    chip.innerHTML = '<div class="letter">' + letter + '</div><div class="price">' + price + " pts</div>";
    chip.addEventListener("click", () => {
      if (!playing) return;
      const draft = (inputEl.value.toLowerCase().padEnd(4, " ") || currentWord).split("");
      const base = draft.join("").trim().length === 4 ? draft : currentWord.split("");
      base[selectedTile] = letter.toLowerCase();
      inputEl.value = base.join("").toUpperCase();
      inputEl.focus();
    });
    chipsEl.appendChild(chip);
  }
}

function renderHud() {
  scoreEl.textContent = score;
  timeEl.textContent = secondsLeft;
  timeEl.className = "value" + (secondsLeft <= 10 && playing ? " low" : "");
  chainEl.textContent = chain;
}

function renderTrail() {
  trailEl.innerHTML = trail.map((word, i) => (i === trail.length - 1 ? "<b>" + word.toUpperCase() + "</b>" : word.toUpperCase())).join(" → ");
}

function setFeedback(text, kind) {
  feedbackEl.textContent = text;
  feedbackEl.className = "feedback" + (kind ? " " + kind : "");
}

function reject(text) {
  setFeedback(text, "bad");
  tilesEl.classList.remove("shake");
  void tilesEl.offsetWidth;
  tilesEl.classList.add("shake");
  beep(160, 0.15);
}

function changedIndexOf(next) {
  for (let i = 0; i < 4; i++) if (currentWord[i] !== next[i]) return i;
  return -1;
}

function submitMorph(raw) {
  if (!playing) return;
  const next = raw.trim().toLowerCase();
  if (next.length !== 4) return reject("A morph needs a four-letter word.");
  if (next === currentWord) return reject("That is the same word — change one letter.");
  if (morphDistance(currentWord, next) !== 1) return reject("Change exactly one letter of " + currentWord.toUpperCase() + ".");
  if (!isWord(next)) return reject(next.toUpperCase() + " is not in the dictionary.");
  if (usedWords.has(next)) return reject(next.toUpperCase() + " already traded in this chain.");
  const index = changedIndexOf(next);
  const letter = next[index].toUpperCase();
  const price = priceOf(market, letter);
  chain += 1;
  bestChain = Math.max(bestChain, chain);
  morphs += 1;
  const gained = morphPoints(price, chain);
  score += gained;
  currentWord = next;
  usedWords.add(next);
  trail.push(next);
  market = shiftMarket(market, letter, rng);
  selectedTile = index;
  inputEl.value = "";
  renderTiles(index);
  renderMarket();
  renderHud();
  renderTrail();
  setFeedback("+" + gained + " — " + letter + " paid " + price + " × 10" + (chain > 1 ? " plus chain bonus " + (chain - 1) * 5 : "") + ". Market drifted.", "good");
  beep(520 + price * 30, 0.12);
}

function newSeed() {
  if (!playing) return;
  if (score < SEED_COST) return reject("A new seed costs " + SEED_COST + " points — morph once first.");
  score -= SEED_COST;
  let seed = START_WORD;
  do {
    seed = WORDS[Math.floor(rng() * WORDS.length)];
  } while (usedWords.has(seed));
  currentWord = seed;
  usedWords.add(seed);
  trail.push(seed);
  chain = 0;
  inputEl.value = "";
  renderTiles(-1);
  renderHud();
  renderTrail();
  setFeedback("New seed " + seed.toUpperCase() + " on the board. Chain reset.", "");
  beep(300, 0.12);
}

function endGame() {
  playing = false;
  clearInterval(timerId);
  renderHud();
  document.getElementById("finalScore").textContent = score;
  document.getElementById("finalMorphs").textContent = morphs;
  document.getElementById("finalChain").textContent = bestChain;
  document.getElementById("finalTrail").innerHTML = trail.map((word) => word.toUpperCase()).join(" → ");
  document.getElementById("endOverlay").classList.remove("hidden");
  beep(392, 0.2);
}

function startGame() {
  market = makeMarket(rng);
  currentWord = START_WORD;
  usedWords = new Set([START_WORD]);
  trail = [START_WORD];
  score = 0;
  chain = 0;
  bestChain = 0;
  morphs = 0;
  secondsLeft = ROUND_SECONDS;
  selectedTile = 0;
  playing = true;
  document.getElementById("startOverlay").classList.add("hidden");
  document.getElementById("endOverlay").classList.add("hidden");
  inputEl.value = "";
  renderTiles(-1);
  renderMarket();
  renderHud();
  renderTrail();
  setFeedback("Morph " + START_WORD.toUpperCase() + " — change one letter into a real word.", "");
  inputEl.focus();
  clearInterval(timerId);
  timerId = setInterval(() => {
    secondsLeft -= 1;
    renderHud();
    if (secondsLeft <= 0) endGame();
  }, 1000);
}

document.getElementById("startButton").addEventListener("click", startGame);
document.getElementById("restartButton").addEventListener("click", startGame);
document.getElementById("morphButton").addEventListener("click", () => submitMorph(inputEl.value));
document.getElementById("seedButton").addEventListener("click", newSeed);
document.getElementById("soundButton").addEventListener("click", (event) => {
  soundOn = !soundOn;
  event.target.textContent = "Sound: " + (soundOn ? "on" : "off");
});
inputEl.addEventListener("keydown", (event) => {
  if (event.key === "Enter") submitMorph(inputEl.value);
});

renderTiles(-1);
renderMarket();
renderHud();
renderTrail();

// Screenshot hooks: ?shot=play or ?shot=end drives the real game into a readable state.
const shot = new URLSearchParams(location.search).get("shot");
if (shot === "play" || shot === "end") {
  rng = seededRng(7);
  startGame();
  submitMorph("wore");
  submitMorph("wire");
  submitMorph("wide");
  secondsLeft = 64;
  renderHud();
  if (shot === "end") {
    submitMorph("wade");
    submitMorph("wage");
    secondsLeft = 0;
    endGame();
  }
}
