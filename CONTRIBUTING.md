# Contributing New Poker Variants

Want to invent a new house game for our table? You only need to edit **`src/engine/variants.js`**:

1. Open `src/engine/variants.js` and copy an existing block (like `BAMA` or `SHORT_DECK`).
2. Give it a unique key (e.g., `PINEAPPLE`), set `holeCount`, `openCount`, and `minRank` (`2` for 52-card deck, `6` for Short Deck).
3. Commit your change to a branch and open a Pull Request—GitHub Pages will automatically rebuild the live table once merged!
