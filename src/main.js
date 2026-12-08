import React, { useState, useEffect } from "https://esm.sh/react@18.3.1";
import { createRoot } from "https://esm.sh/react-dom@18.3.1/client";
import htm from "https://esm.sh/htm@3.1.1";
import {
  auth,
  db,
  onAuthStateChanged,
  getRedirectResult,
  ref,
  set,
  get,
  onValue,
} from "./config/firebase.js";
import { createDeck, fisherYatesCryptoShuffle, computeDeckHash } from "./engine/deck.js";
import { VARIANTS } from "./engine/variants.js";
import { evaluatePlayerHand, decideBotAction } from "./engine/evaluator.js";
import { ensureUserProfile, recordHandStatsForPlayers } from "./services/profileService.js";
import { LoginGate } from "./components/LoginGate.js";
import { PokerTable } from "./components/PokerTable.js";

const html = htm.bind(React.createElement);

function normalizeRoomState(raw) {
  if (!raw) return null;
  const seats = [0, 1, 2, 3].map((idx) => {
    const s = (raw.seats && raw.seats[idx]) || {};
    return {
      index: idx,
      uid: s.uid || null,
      name: s.name || "Open Seat",
      isBot: Boolean(s.isBot),
      occupied: Boolean(s.occupied),
      chips: Number(s.chips || 0),
      totalBuyIn: Number(s.totalBuyIn || 0),
      handStartChips: Number(s.handStartChips || s.chips || 0),
      vpipThisHand: Boolean(s.vpipThisHand),
      pfrThisHand: Boolean(s.pfrThisHand),
      holeCards: Array.isArray(s.holeCards) ? s.holeCards : [],
      openCard: s.openCard || null,
      currentBet: Number(s.currentBet || 0),
      folded: Boolean(s.folded),
      allIn: Boolean(s.allIn),
      lastAction: s.lastAction || "",
    };
  });
  return {
    ...raw,
    deck: Array.isArray(raw.deck) ? raw.deck : [],
    burnPile: Array.isArray(raw.burnPile) ? raw.burnPile : [],
    board: Array.isArray(raw.board) ? raw.board : [],
    actedThisStreet: Array.isArray(raw.actedThisStreet) ? raw.actedThisStreet : [],
    winners: Array.isArray(raw.winners) ? raw.winners : [],
    auditLog: Array.isArray(raw.auditLog) ? raw.auditLog : [],
    seats,
  };
}

function App() {
  const [userProfile, setUserProfile] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [activeRoomCode, setActiveRoomCode] = useState(() => localStorage.getItem("bama_last_room") || null);
  const [mySeatIndex, setMySeatIndex] = useState(0);
  const [tableState, setTableState] = useState(null);
  const [isBusy, setIsBusy] = useState(false);
  const [syncStatus, setSyncStatus] = useState("Live");

  useEffect(() => {
    getRedirectResult(auth).catch(() => {});
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        const profile = await ensureUserProfile(fbUser);
        setUserProfile(profile);
      } else {
        setUserProfile(null);
      }
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!activeRoomCode || !userProfile) return;
    const roomRef = ref(db, `rooms/${activeRoomCode}`);
    const unsub = onValue(
      roomRef,
      (snap) => {
        if (!snap.exists()) {
          setActiveRoomCode(null);
          localStorage.removeItem("bama_last_room");
          setTableState(null);
          return;
        }
        const norm = normalizeRoomState(snap.val());
        const lockedIdx = norm.seats.findIndex((s) => s.uid === userProfile.uid);
        if (lockedIdx !== -1) {
          setMySeatIndex(lockedIdx);
        }
        setTableState(norm);
        setSyncStatus("Live");
      },
      () => setSyncStatus("Reconnecting...")
    );
    return () => unsub();
  }, [activeRoomCode, userProfile?.uid]);

  const saveRoom = async (nextState) => {
    setTableState(nextState);
    setSyncStatus("Syncing...");
    await set(ref(db, `rooms/${nextState.roomCode}`), { ...nextState, updatedAt: Date.now() });
    setSyncStatus("Live");
  };

  const handleCreateRoom = async (withBots = false) => {
    if (!userProfile) return;
    setIsBusy(true);
    try {
      const code = Math.random().toString(36).substring(2, 6).toUpperCase();
      const buyIn = 1000;
      const seats = [
        {
          index: 0,
          uid: userProfile.uid,
          name: userProfile.displayName,
          isBot: false,
          occupied: true,
          chips: buyIn,
          totalBuyIn: buyIn,
          holeCards: [],
          openCard: null,
          currentBet: 0,
          folded: false,
          allIn: false,
          lastAction: "",
        },
        ...[1, 2, 3].map((idx) => ({
          index: idx,
          uid: withBots ? `bot_${idx}` : null,
          name: withBots ? ["Alex (Bot)", "Sam (Bot)", "Jordan (Bot)"][idx - 1] : "Open Seat",
          isBot: withBots,
          occupied: withBots,
          chips: withBots ? buyIn : 0,
          totalBuyIn: withBots ? buyIn : 0,
          holeCards: [],
          openCard: null,
          currentBet: 0,
          folded: false,
          allIn: false,
          lastAction: "",
        })),
      ];

      const initialState = {
        roomCode: code,
        variant: "BAMA",
        smallBlind: 10,
        bigBlind: 20,
        defaultBuyIn: buyIn,
        dealerIndex: 0,
        handNumber: 0,
        stage: "WAITING",
        deck: [],
        burnPile: [],
        board: [],
        pot: 0,
        currentBet: 0,
        minRaise: 20,
        turnIndex: -1,
        actedThisStreet: [],
        seats,
        winners: [],
        auditLog: [],
        statusBanner: withBots
          ? 'Table ready! Click "Deal Hand" to start.'
          : `Share Room Code ${code} with your 3 friends!`,
      };

      await saveRoom(initialState);
      localStorage.setItem("bama_last_room", code);
      setActiveRoomCode(code);
      setMySeatIndex(0);
    } finally {
      setIsBusy(false);
    }
  };

  const handleJoinRoom = async (code) => {
    if (!code || !userProfile) return;
    setIsBusy(true);
    try {
      const snap = await get(ref(db, `rooms/${code}`));
      if (!snap.exists()) {
        alert(`Room "${code}" not found.`);
        return;
      }
      const parsed = normalizeRoomState(snap.val());

      const existingIdx = parsed.seats.findIndex((s) => s.uid === userProfile.uid);
      if (existingIdx !== -1) {
        localStorage.setItem("bama_last_room", code);
        setActiveRoomCode(code);
        setMySeatIndex(existingIdx);
        setTableState(parsed);
        return;
      }

      const openIdx = parsed.seats.findIndex((s) => !s.occupied);
      if (openIdx === -1) {
        alert("All 4 seats are currently occupied!");
        return;
      }

      const updatedSeats = parsed.seats.map((s, idx) =>
        idx === openIdx
          ? {
              ...s,
              uid: userProfile.uid,
              name: userProfile.displayName,
              isBot: false,
              occupied: true,
              chips: parsed.defaultBuyIn || 1000,
              totalBuyIn: parsed.defaultBuyIn || 1000,
            }
          : s
      );

      const nextState = {
        ...parsed,
        seats: updatedSeats,
        statusBanner: `${userProfile.displayName} joined Seat ${openIdx + 1}!`,
      };
      await saveRoom(nextState);
      localStorage.setItem("bama_last_room", code);
      setActiveRoomCode(code);
      setMySeatIndex(openIdx);
    } finally {
      setIsBusy(false);
    }
  };

  const startNewHand = async () => {
    if (!tableState) return;
    const activeSeats = tableState.seats.filter((s) => s.occupied && s.chips > 0);
    if (activeSeats.length < 2) {
      alert("Need at least 2 players with chips to deal.");
      return;
    }

    const variantConfig = VARIANTS[tableState.variant] || VARIANTS.HOLDEM;
    const rawDeck = createDeck(variantConfig.minRank);
    const shuffledDeck = fisherYatesCryptoShuffle(rawDeck);
    const salt = Array.from(window.crypto.getRandomValues(new Uint32Array(2)))
      .map((n) => n.toString(16))
      .join("");
    const sha256 = await computeDeckHash(shuffledDeck, salt);

    let nextDealer = (tableState.dealerIndex + 1) % 4;
    while (!tableState.seats[nextDealer].occupied || tableState.seats[nextDealer].chips <= 0) {
      nextDealer = (nextDealer + 1) % 4;
    }

    const getNextOccupied = (fromIdx) => {
      let idx = (fromIdx + 1) % 4;
      while (!tableState.seats[idx].occupied || tableState.seats[idx].chips <= 0) {
        idx = (idx + 1) % 4;
      }
      return idx;
    };

    const sbIdx = activeSeats.length === 2 ? nextDealer : getNextOccupied(nextDealer);
    const bbIdx = getNextOccupied(sbIdx);

    const newSeats = tableState.seats.map((s) => ({
      ...s,
      holeCards: [],
      openCard: null,
      currentBet: 0,
      handStartChips: s.chips,
      vpipThisHand: false,
      pfrThisHand: false,
      folded: !s.occupied || s.chips <= 0,
      allIn: false,
      lastAction: "",
    }));

    const deckCopy = [...shuffledDeck];
    const burnPile = [];

    for (let round = 0; round < variantConfig.holeCount; round++) {
      let cursor = getNextOccupied(nextDealer);
      for (let count = 0; count < activeSeats.length; count++) {
        newSeats[cursor].holeCards.push(deckCopy.shift());
        cursor = getNextOccupied(cursor);
      }
    }

    let bamaNote = "";
    if (variantConfig.openCount > 0) {
      burnPile.push(deckCopy.shift());
      let cursor = getNextOccupied(nextDealer);
      for (let count = 0; count < activeSeats.length; count++) {
        newSeats[cursor].openCard = deckCopy.shift();
        cursor = getNextOccupied(cursor);
      }
      bamaNote = " • Burned 1 & dealt 1 open card each";
    }

    const sbAmount = Math.min(newSeats[sbIdx].chips, tableState.smallBlind);
    newSeats[sbIdx].chips -= sbAmount;
    newSeats[sbIdx].currentBet = sbAmount;
    newSeats[sbIdx].lastAction = `SB $${sbAmount}`;
    if (newSeats[sbIdx].chips === 0) newSeats[sbIdx].allIn = true;

    const bbAmount = Math.min(newSeats[bbIdx].chips, tableState.bigBlind);
    newSeats[bbIdx].chips -= bbAmount;
    newSeats[bbIdx].currentBet = bbAmount;
    newSeats[bbIdx].lastAction = `BB $${bbAmount}`;
    if (newSeats[bbIdx].chips === 0) newSeats[bbIdx].allIn = true;

    const firstToAct = getNextOccupied(bbIdx);
    const handNum = tableState.handNumber + 1;

    await saveRoom({
      ...tableState,
      dealerIndex: nextDealer,
      handNumber: handNum,
      stage: "PREFLOP",
      deck: deckCopy,
      burnPile,
      board: [],
      pot: sbAmount + bbAmount,
      currentBet: bbAmount,
      minRaise: tableState.bigBlind,
      turnIndex: firstToAct,
      actedThisStreet: [],
      seats: newSeats,
      winners: [],
      auditLog: [
        {
          handNumber: handNum,
          variant: variantConfig.name,
          sha256,
          timestamp: new Date().toLocaleTimeString(),
        },
        ...tableState.auditLog.slice(0, 14),
      ],
      statusBanner: `Hand #${handNum} (${variantConfig.shortName}) dealt${bamaNote}`,
    });
  };

  const resolveShowdownAndRecordStats = async (state) => {
    const contenders = state.seats.filter((s) => s.occupied && !s.folded);
    let updatedSeats = state.seats;
    let winnerSummary = [];
    let bannerText = "";

    if (contenders.length === 1) {
      const winner = contenders[0];
      updatedSeats = state.seats.map((s) =>
        s.index === winner.index ? { ...s, chips: s.chips + state.pot, lastAction: `Won $${state.pot}` } : s
      );
      winnerSummary = [{ seatIndex: winner.index, name: winner.name, amount: state.pot, handName: "Uncontested Pot" }];
      bannerText = `${winner.name} wins $${state.pot}!`;
    } else {
      const evaluated = contenders.map((s) => ({
        seat: s,
        evalResult: evaluatePlayerHand(s.holeCards, state.board, state.variant, s.openCard),
      }));
      const maxScore = Math.max(...evaluated.map((e) => e.evalResult?.score || 0));
      const topWinners = evaluated.filter((e) => (e.evalResult?.score || 0) === maxScore);
      const share = Math.floor(state.pot / topWinners.length);
      const remainder = state.pot - share * topWinners.length;

      winnerSummary = topWinners.map((w, idx) => ({
        seatIndex: w.seat.index,
        name: w.seat.name,
        amount: share + (idx === 0 ? remainder : 0),
        handName: w.evalResult?.name || "High Card",
      }));

      updatedSeats = state.seats.map((s) => {
        const winEntry = winnerSummary.find((w) => w.seatIndex === s.index);
        if (!winEntry) return s;
        return { ...s, chips: s.chips + winEntry.amount, lastAction: `Won $${winEntry.amount}` };
      });
      bannerText = winnerSummary.map((w) => `${w.name} wins $${w.amount} (${w.handName})`).join(" • ");
    }

    const statsPayload = updatedSeats
      .filter((s) => s.occupied && s.handStartChips > 0)
      .map((s) => {
        const winEntry = winnerSummary.find((w) => w.seatIndex === s.index);
        return {
          uid: s.uid,
          wonAmount: winEntry ? winEntry.amount : 0,
          netDelta: s.chips - s.handStartChips,
          vpip: s.vpipThisHand,
          pfr: s.pfrThisHand,
        };
      });
    recordHandStatsForPlayers(statsPayload);

    return {
      ...state,
      stage: "SHOWDOWN",
      turnIndex: -1,
      seats: updatedSeats,
      winners: winnerSummary,
      statusBanner: bannerText,
    };
  };

  const advanceStreetOrShowdown = async (state) => {
    const deckCopy = [...state.deck];
    const burnPile = [...state.burnPile];
    const board = [...state.board];
    let nextStage = state.stage;

    if (state.stage === "PREFLOP") {
      burnPile.push(deckCopy.shift());
      board.push(deckCopy.shift(), deckCopy.shift(), deckCopy.shift());
      nextStage = "FLOP";
    } else if (state.stage === "FLOP") {
      burnPile.push(deckCopy.shift());
      board.push(deckCopy.shift());
      nextStage = "TURN";
    } else if (state.stage === "TURN") {
      burnPile.push(deckCopy.shift());
      board.push(deckCopy.shift());
      nextStage = "RIVER";
    } else {
      return await resolveShowdownAndRecordStats(state);
    }

    const resetSeats = state.seats.map((s) => ({
      ...s,
      currentBet: 0,
      lastAction: s.folded ? "Folded" : s.allIn ? "All-In" : "",
    }));

    const activeCanAct = resetSeats.filter((s) => s.occupied && !s.folded && !s.allIn);
    if (activeCanAct.length <= 1) {
      let fastState = { ...state, deck: deckCopy, burnPile, board, stage: nextStage, currentBet: 0, seats: resetSeats };
      while (fastState.board.length < 5) {
        fastState.burnPile.push(fastState.deck.shift());
        fastState.board.push(fastState.deck.shift());
      }
      return await resolveShowdownAndRecordStats(fastState);
    }

    let firstIdx = (state.dealerIndex + 1) % 4;
    while (resetSeats[firstIdx].folded || resetSeats[firstIdx].allIn || !resetSeats[firstIdx].occupied) {
      firstIdx = (firstIdx + 1) % 4;
    }

    return {
      ...state,
      stage: nextStage,
      deck: deckCopy,
      burnPile,
      board,
      currentBet: 0,
      minRaise: state.bigBlind,
      turnIndex: firstIdx,
      actedThisStreet: [],
      seats: resetSeats,
      statusBanner: `${nextStage} dealt (1 card burned)`,
    };
  };

  const handlePlayerAction = async (seatIdx, actionType, targetTotalBet = 0) => {
    if (!tableState || tableState.turnIndex !== seatIdx) return;

    const seats = tableState.seats.map((s) => ({ ...s }));
    const actor = seats[seatIdx];
    let pot = tableState.pot;
    let currentBet = tableState.currentBet;
    let minRaise = tableState.minRaise;
    let acted = new Set(tableState.actedThisStreet);

    if (actionType === "FOLD") {
      actor.folded = true;
      actor.lastAction = "Fold";
      acted.add(seatIdx);
    } else if (actionType === "CHECK") {
      actor.lastAction = "Check";
      acted.add(seatIdx);
    } else if (actionType === "CALL") {
      const toCall = Math.min(actor.chips, currentBet - actor.currentBet);
      actor.chips -= toCall;
      actor.currentBet += toCall;
      pot += toCall;
      if (tableState.stage === "PREFLOP" && toCall > 0) actor.vpipThisHand = true;
      if (actor.chips === 0) actor.allIn = true;
      actor.lastAction = actor.allIn ? "All-In" : `Call $${toCall}`;
      acted.add(seatIdx);
} else if (actionType === "RAISE") {
      const toCall = Math.max(0, currentBet - actor.currentBet);
      const potLimitMax = tableState.variant === "OMAHA"
        ? currentBet + 2 * toCall + pot
        : actor.chips + actor.currentBet;
      const maxAllowed = Math.min(actor.chips + actor.currentBet, potLimitMax);
      const totalDesired = Math.min(maxAllowed, Math.max(targetTotalBet, currentBet + minRaise));
      const added = totalDesired - actor.currentBet;
      const raiseDiff = totalDesired - currentBet;
      if (raiseDiff > minRaise) minRaise = raiseDiff;
      actor.chips -= added;
      actor.currentBet = totalDesired;
      currentBet = totalDesired;
      pot += added;
      if (tableState.stage === "PREFLOP") {
        actor.vpipThisHand = true;
        actor.pfrThisHand = true;
      }
      if (actor.chips === 0) actor.allIn = true;
      actor.lastAction = actor.allIn ? `All-In $${totalDesired}` : `Raise $${totalDesired}`;
      acted = new Set([seatIdx]);
    }

    const nonFolded = seats.filter((s) => s.occupied && !s.folded);
    if (nonFolded.length === 1) {
      const finalState = await resolveShowdownAndRecordStats({ ...tableState, seats, pot, currentBet });
      await saveRoom(finalState);
      return;
    }

    const canStillAct = nonFolded.filter((s) => !s.allIn);
    const allMatched = canStillAct.every((s) => s.currentBet === currentBet && acted.has(s.index));

    if (allMatched || canStillAct.length === 0) {
      const nextState = await advanceStreetOrShowdown({
        ...tableState,
        seats,
        pot,
        currentBet,
        minRaise,
        actedThisStreet: Array.from(acted),
      });
      await saveRoom(nextState);
      return;
    }

    let nextTurn = (seatIdx + 1) % 4;
    while (!seats[nextTurn].occupied || seats[nextTurn].folded || seats[nextTurn].allIn) {
      nextTurn = (nextTurn + 1) % 4;
    }

    await saveRoom({
      ...tableState,
      seats,
      pot,
      currentBet,
      minRaise,
      turnIndex: nextTurn,
      actedThisStreet: Array.from(acted),
    });
  };

  useEffect(() => {
    if (!tableState || mySeatIndex !== 0) return;
    if (["PREFLOP", "FLOP", "TURN", "RIVER"].includes(tableState.stage)) {
      const activeSeat = tableState.seats[tableState.turnIndex];
      if (activeSeat && activeSeat.isBot && !activeSeat.folded && !activeSeat.allIn) {
        const timer = setTimeout(() => {
          const decision = decideBotAction(activeSeat, tableState);
          handlePlayerAction(activeSeat.index, decision.type, decision.amount);
        }, 650);
        return () => clearTimeout(timer);
      }
    }
  }, [tableState?.turnIndex, tableState?.stage, tableState?.handNumber, mySeatIndex]);

  if (authLoading) {
    return html`<div className="min-h-screen bg-[#06130e] text-slate-300 flex items-center justify-center text-sm">Loading BAMA Poker Club...</div>`;
  }

  if (!tableState || !userProfile) {
    return html`
      <${LoginGate}
        userProfile=${userProfile}
        onProfileUpdated=${setUserProfile}
        onGuestContinue=${(name) => setUserProfile({ uid: `guest_${Date.now()}`, displayName: name, stats: {} })}
        onCreateRoom=${handleCreateRoom}
        onJoinRoom=${handleJoinRoom}
        isBusy=${isBusy}
      />
    `;
  }

  return html`
    <${PokerTable}
      tableState=${tableState}
      mySeatIndex=${mySeatIndex}
      syncStatus=${syncStatus}
      onStartHand=${startNewHand}
      onPlayerAction=${handlePlayerAction}
      onSwitchVariant=${(v) => saveRoom({ ...tableState, variant: v, statusBanner: `Switched to ${VARIANTS[v].name}` })}
      onUpdateBlinds=${(sb, bb) => saveRoom({ ...tableState, smallBlind: sb, bigBlind: bb })}
      onIssueRebuy=${(idx, amt) =>
        saveRoom({
          ...tableState,
          seats: tableState.seats.map((s, i) => (i === idx ? { ...s, chips: s.chips + amt, totalBuyIn: s.totalBuyIn + amt } : s)),
          statusBanner: `Added $${amt} rebuy to ${tableState.seats[idx].name}`,
        })}
      onLeaveRoom=${() => {
        localStorage.removeItem("bama_last_room");
        setActiveRoomCode(null);
        setTableState(null);
      }}
    />
  `;
}

createRoot(document.getElementById("root")).render(html`<${App} />`);
