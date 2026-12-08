# BAMA Poker Club

Live cross-phone multiplayer poker web app supporting **BAMA**, **No-Limit Hold'em**, **Short Deck (6+)**, and **Omaha (PLO)** with CSPRNG authentic dealing, Google Sign-In seat locking, and career player stats.

## Features
- **BAMA Variant:** 2 private hole cards → burn 1 card → 1 publicly visible open card per player before pre-flop betting.
- **100% Authentic Dealing:** Uses browser `crypto.getRandomValues()` Fisher-Yates shuffle, clockwise single-card dealing, physical burn piles, and SHA-256 deck audit logs.
- **Google Profiles & Career Stats:** Automatically tracks Hands Played, Win %, VPIP %, PFR %, and All-Time Net Chips.
