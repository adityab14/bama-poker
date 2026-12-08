import { cryptoRandomInt } from "./deck.js";
import { VARIANTS } from "./variants.js";

function getCombinations(arr, k) {
  if (k === 0) return [[]];
  if (arr.length < k) return [];
  const [first, ...rest] = arr;
  const withFirst = getCombinations(rest, k - 1).map((comb) => [first, ...comb]);
  const withoutFirst = getCombinations(rest, k);
  return [...withFirst, ...withoutFirst];
}

export function evaluate5CardHand(cards, variantConfig = VARIANTS.HOLDEM) {
  const isShortDeck = Boolean(variantConfig.flushBeatsFullHouse);
  const sorted = [...cards].sort((a, b) => b.rank - a.rank);
  const ranks = sorted.map((c) => c.rank);
  const suits = sorted.map((c) => c.suit);

  const isFlush = suits.every((s) => s === suits[0]);
  const counts = {};
  for (const r of ranks) counts[r] = (counts[r] || 0) + 1;

  const groups = Object.entries(counts)
    .map(([r, count]) => ({ rank: Number(r), count }))
    .sort((a, b) => b.count - a.count || b.rank - a.rank);

  let isStraight = false;
  let straightHigh = 0;

  if (groups.length === 5) {
    if (ranks[0] - ranks[4] === 4) {
      isStraight = true;
      straightHigh = ranks[0];
    } else if (!isShortDeck && ranks[0] === 14 && ranks[1] === 5 && ranks[2] === 4 && ranks[3] === 3 && ranks[4] === 2) {
      isStraight = true;
      straightHigh = 5;
    } else if (isShortDeck && ranks[0] === 14 && ranks[1] === 9 && ranks[2] === 8 && ranks[3] === 7 && ranks[4] === 6) {
      isStraight = true;
      straightHigh = 9;
    }
  }

  const rankName = (v) => {
    if (v === 14) return "Ace";
    if (v === 13) return "King";
    if (v === 12) return "Queen";
    if (v === 11) return "Jack";
    return String(v);
  };

  const encodeScore = (category, tieBreakers) => {
    let score = category * Math.pow(16, 5);
    for (let i = 0; i < tieBreakers.length; i++) {
      score += tieBreakers[i] * Math.pow(16, 4 - i);
    }
    return score;
  };

  if (isStraight && isFlush) {
    return {
      score: encodeScore(9, [straightHigh]),
      name: straightHigh === 14 ? "Royal Flush" : `Straight Flush (${rankName(straightHigh)}-high)`,
    };
  }
  if (groups[0].count === 4) {
    return {
      score: encodeScore(8, [groups[0].rank, groups[1].rank]),
      name: `Four of a Kind (${rankName(groups[0].rank)}s)`,
    };
  }
  if (isShortDeck && isFlush) {
    return { score: encodeScore(7, ranks), name: `Flush (${rankName(ranks[0])}-high)` };
  }
  if (groups[0].count === 3 && groups[1].count === 2) {
    return {
      score: encodeScore(isShortDeck ? 6 : 7, [groups[0].rank, groups[1].rank]),
      name: `Full House (${rankName(groups[0].rank)}s full of ${rankName(groups[1].rank)}s)`,
    };
  }
  if (!isShortDeck && isFlush) {
    return { score: encodeScore(6, ranks), name: `Flush (${rankName(ranks[0])}-high)` };
  }
  if (isStraight) {
    return {
      score: encodeScore(variantConfig.tripsBeatsStraight ? 4 : 5, [straightHigh]),
      name: `Straight (${rankName(straightHigh)}-high)`,
    };
  }
  if (groups[0].count === 3) {
    return {
      score: encodeScore(variantConfig.tripsBeatsStraight ? 5 : 4, [groups[0].rank, groups[1].rank, groups[2].rank]),
      name: `Three of a Kind (${rankName(groups[0].rank)}s)`,
    };
  }
  if (groups[0].count === 2 && groups[1].count === 2) {
    return {
      score: encodeScore(3, [groups[0].rank, groups[1].rank, groups[2].rank]),
      name: `Two Pair (${rankName(groups[0].rank)}s & ${rankName(groups[1].rank)}s)`,
    };
  }
  if (groups[0].count === 2) {
    return {
      score: encodeScore(2, [groups[0].rank, groups[1].rank, groups[2].rank, groups[3].rank]),
      name: `Pair of ${rankName(groups[0].rank)}s`,
    };
  }
  return { score: encodeScore(1, ranks), name: `${rankName(ranks[0])} High` };
}

export function evaluatePlayerHand(holeCards, boardCards, variantKey, openCard = null) {
  if (!holeCards || holeCards.length === 0) return null;
  const variantConfig = VARIANTS[variantKey] || VARIANTS.HOLDEM;

  if (variantConfig.exactHoleUsed === 2) {
    if (holeCards.length < 4 || boardCards.length < 3) return null;
    const holeCombs = getCombinations(holeCards, 2);
    const boardCombs = getCombinations(boardCards, 3);
    let best = { score: -1, name: "" };
    for (const h2 of holeCombs) {
      for (const b3 of boardCombs) {
        const res = evaluate5CardHand([...h2, ...b3], variantConfig);
        if (res.score > best.score) best = res;
      }
    }
    return best;
  }

  const combined = openCard ? [...holeCards, openCard, ...boardCards] : [...holeCards, ...boardCards];
  if (combined.length < 5) {
    const sorted = [...combined].sort((a, b) => b.rank - a.rank);
    if (sorted.length >= 2 && sorted[0].rank === sorted[1].rank) {
      return { score: 0, name: "Pocket Pair" };
    }
    return { score: 0, name: `${sorted[0]?.label || ""} High` };
  }

  const combs = getCombinations(combined, 5);
  let best = { score: -1, name: "" };
  for (const c5 of combs) {
    const res = evaluate5CardHand(c5, variantConfig);
    if (res.score > best.score) best = res;
  }
  return best;
}

export function decideBotAction(seat, state) {
  const toCall = Math.max(0, state.currentBet - seat.currentBet);
  const hole = seat.holeCards || [];
  const openCard = seat.openCard || null;
  const board = state.board || [];
  const evalRes = evaluatePlayerHand(hole, board, state.variant, openCard);

  const allKnown = openCard ? [...hole, openCard] : hole;
  const highCard = Math.max(...allKnown.map((c) => c.rank), 0);
  const hasPairInHand = allKnown.length >= 2 && new Set(allKnown.map((c) => c.rank)).size < allKnown.length;

  let strength = 0.35;
  if (board.length === 0) {
    strength = (highCard / 14) * 0.5 + (hasPairInHand ? 0.35 : 0);
    if (openCard && openCard.rank >= 13) strength += 0.1;
  } else if (evalRes) {
    const cat = Math.floor(evalRes.score / Math.pow(16, 5));
    strength = Math.min(0.98, 0.2 + cat * 0.14);
  }

  const jitter = (cryptoRandomInt(100) - 50) / 350;
  const effectiveStrength = strength + jitter;

  const maxAllowed = state.variant === "OMAHA"
    ? Math.min(seat.chips + seat.currentBet, state.currentBet + 2 * toCall + state.pot)
    : seat.chips + seat.currentBet;

  if (toCall === 0) {
    if (effectiveStrength > 0.68 && maxAllowed >= state.currentBet + state.bigBlind) {
      const target = Math.min(maxAllowed, state.currentBet + state.bigBlind * 2);
      return { type: "RAISE", amount: target };
    }
    return { type: "CHECK", amount: 0 };
  }
  if (toCall >= seat.chips) {
    return effectiveStrength > 0.58 ? { type: "CALL", amount: seat.chips } : { type: "FOLD", amount: 0 };
  }
  if (effectiveStrength < 0.34 && toCall > state.bigBlind) {
    return { type: "FOLD", amount: 0 };
  }
  if (effectiveStrength > 0.78 && maxAllowed >= state.currentBet + Math.max(state.minRaise, state.bigBlind * 2)) {
    const target = Math.min(maxAllowed, state.currentBet + Math.max(state.minRaise, state.bigBlind * 2));
    return { type: "RAISE", amount: target };
  }
  return { type: "CALL", amount: toCall };
}
