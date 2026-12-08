# BAMA Poker Club — Project Context & Roadmap

## Live Architecture
- **Hosting:** GitHub Pages (`https://adityab14.github.io/bama-poker/`) + Google Sites embed
- **Backend & Auth:** Firebase Realtime Database (`https://bama-poker-default-rtdb.firebaseio.com`) + Firebase Google Sign-In
- **Stack:** Vanilla ES Modules + React 18 + `htm` + Tailwind CSS (zero build step)

## Implemented Games & Rules
1. **BAMA:** 2 private hole cards clockwise → burn 1 card → 1 publicly visible face-up `OPEN` card per player before pre-flop betting. Standard NL Hold'em betting & best 5 of 8 cards.
2. **No-Limit Hold'em:** Standard 52-card deck, 2 hole cards, best 5 of 7.
3. **Short Deck (6+):** 36-card deck (2s–5s removed), Flush beats Full House, Three of a Kind beats Straight.
4. **Omaha (PLO):** 4 hole cards, must use exact 2 hole cards + 3 community board cards.
5. **Authenticity:** `crypto.getRandomValues()` Fisher-Yates shuffle, clockwise single-card dealing, physical burn pile, SHA-256 deck audit log.

## Upcoming Feature Roadmap
- [ ] **Real-Money Buy-In & Settlement:** Prompt for real `$` buy-in value per session/rebuy (e.g., `$20 = 1,000 chips`), calculate end-of-night Venmo/Zelle transfers, and track multi-session `$` bankroll.
- [ ] **Hand History & Show/Muck:** Store last 50 hands in Firebase with street-by-street action replay and Show/Muck buttons at showdown.
- [ ] **Table Polish:** Turn alert sound/vibration, shot clock timer, Double Board, Bomb Pots, Run It Twice, and 7-2 Bounty toggles.
- [ ] **Custom Game Inventor UI:** Modal allowing the host to create new variants without editing code.