import React, { useState, useMemo } from "https://esm.sh/react@18.3.1";
import htm from "https://esm.sh/htm@3.1.1";
import { VARIANTS } from "../engine/variants.js";
import { evaluatePlayerHand } from "../engine/evaluator.js";
import { fetchClubLeaderboard } from "../services/profileService.js";

const html = htm.bind(React.createElement);

function PlayingCard({ card, hidden = false, small = false, isOpenCard = false }) {
  const sizeClass = small ? "card-sm" : "card-lg";

  if (hidden || !card) {
    return html`
      <div className=${`${sizeClass} shrink-0 bg-gradient-to-br from-blue-800 via-indigo-900 to-slate-900 border-2 border-blue-400/50 shadow-md flex items-center justify-center select-none relative overflow-hidden`}>
        <div className="w-4/5 h-4/5 border border-blue-300/20 rounded-sm opacity-40" />
      </div>
    `;
  }

  return html`
    <div
      className=${`${sizeClass} shrink-0 bg-white border ${
        isOpenCard ? "border-amber-400 ring-2 ring-amber-400/80 shadow-amber-500/30" : "border-slate-300"
      } shadow-lg flex flex-col justify-between p-1 select-none relative`}
    >
      ${isOpenCard && html`
        <span className="absolute -top-2 left-1/2 -translate-x-1/2 px-1 bg-amber-400 text-slate-950 font-black text-[7px] uppercase tracking-wider rounded shadow">
          OPEN
        </span>
      `}
      <div className=${`font-extrabold leading-none ${card.color} flex items-center gap-0.5`}>
        <span>${card.label}</span>
        <span className="text-[9px] sm:text-xs">${card.symbol}</span>
      </div>
      <div className=${`text-center text-base sm:text-xl leading-none ${card.color}`}>
        ${card.symbol}
      </div>
      <div className=${`font-extrabold leading-none ${card.color} self-end rotate-180 flex items-center gap-0.5`}>
        <span>${card.label}</span>
        <span className="text-[9px] sm:text-xs">${card.symbol}</span>
      </div>
    </div>
  `;
}

function SeatPod({ seat, isDealer, isTurn, isShowdown, isMe, liveHandName }) {
  if (!seat || !seat.occupied) {
    return html`
      <div className="px-3 py-2 rounded-xl border border-dashed border-emerald-300/20 bg-black/20 text-[11px] text-emerald-200/40">
        Open Seat
      </div>
    `;
  }

  const showHoleCards = isMe || isShowdown;

  return html`
    <div
      className=${`flex flex-col items-center p-2 rounded-xl border transition ${
        isTurn ? "bg-slate-900/95 border-amber-400 shadow-lg shadow-amber-400/20" : "bg-slate-950/85 border-slate-700/80"
      } ${seat.folded ? "opacity-45" : ""}`}
    >
      <div className="flex items-center gap-1 mb-1">
        <div className="flex items-center gap-1">
          ${seat.holeCards?.map(
            (card, i) => html`<${PlayingCard} key=${card.id || i} card=${card} hidden=${!showHoleCards} small=${!isMe} />`
          )}
        </div>
        ${seat.openCard && html`
          <div className="pl-1 border-l border-amber-400/40">
            <${PlayingCard} card=${seat.openCard} hidden=${false} small=${!isMe} isOpenCard=${true} />
          </div>
        `}
      </div>

      <div className="flex items-center gap-1 text-[11px] sm:text-xs">
        ${isDealer && html`
          <span className="w-4 h-4 rounded-full bg-white text-slate-950 font-black text-[9px] flex items-center justify-center shadow">
            D
          </span>
        `}
        <span className="font-bold text-white truncate max-w-[85px] sm:max-w-none">${seat.name}</span>
        <span className="text-amber-300 font-extrabold">$${seat.chips}</span>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1 mt-0.5">
        ${seat.currentBet > 0 && html`
          <span className="px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-300 text-[9px] font-bold">
            Bet $${seat.currentBet}
          </span>
        `}
        ${seat.lastAction && html`
          <span className="px-1.5 py-0.2 rounded-full bg-slate-800 text-slate-300 text-[9px]">
            ${seat.lastAction}
          </span>
        `}
        ${isMe && liveHandName && html`
          <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-300 text-[9px] font-bold">
            ${liveHandName}
          </span>
        `}
      </div>
    </div>
  `;
}

function ModalShell({ title, onClose, children }) {
  return html`
    <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-3 z-50">
      <div className="max-w-md w-full bg-slate-900 border border-slate-700 rounded-2xl p-4 shadow-2xl space-y-3">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <h2 className="font-bold text-sm sm:text-base text-white">${title}</h2>
          <button onClick=${onClose} className="text-slate-400 hover:text-white text-sm font-bold px-2 py-0.5 cursor-pointer">
            ✕
          </button>
        </div>
        ${children}
      </div>
    </div>
  `;
}

export function PokerTable({
  tableState,
  mySeatIndex,
  syncStatus,
  onStartHand,
  onPlayerAction,
  onSwitchVariant,
  onUpdateBlinds,
  onIssueRebuy,
  onLeaveRoom,
}) {
  const [activeModal, setActiveModal] = useState(null);
  const [customRaise, setCustomRaise] = useState(40);
  const [copiedCode, setCopiedCode] = useState(false);
  const [leaderboard, setLeaderboard] = useState([]);
  const [loadingBoard, setLoadingBoard] = useState(false);

  const openStatsModal = async () => {
    setActiveModal("STATS");
    setLoadingBoard(true);
    try {
      const rows = await fetchClubLeaderboard();
      setLeaderboard(rows);
    } finally {
      setLoadingBoard(false);
    }
  };

  const getRelativeSeat = (offset) => tableState.seats[(mySeatIndex + offset) % 4];
  const bottomSeat = getRelativeSeat(0);
  const leftSeat = getRelativeSeat(1);
  const topSeat = getRelativeSeat(2);
  const rightSeat = getRelativeSeat(3);

  const myLiveHandEval = useMemo(() => {
    if (!bottomSeat || !bottomSeat.holeCards?.length) return null;
    return evaluatePlayerHand(bottomSeat.holeCards, tableState.board, tableState.variant, bottomSeat.openCard);
  }, [tableState, bottomSeat]);

  const activeVariant = VARIANTS[tableState.variant] || VARIANTS.HOLDEM;
  const isMyTurn =
    ["PREFLOP", "FLOP", "TURN", "RIVER"].includes(tableState.stage) &&
    tableState.turnIndex === mySeatIndex &&
    bottomSeat &&
    !bottomSeat.folded &&
    !bottomSeat.allIn;

  const toCallAmount = bottomSeat ? Math.max(0, tableState.currentBet - bottomSeat.currentBet) : 0;
  const canDealNow = tableState.stage === "WAITING" || tableState.stage === "SHOWDOWN";

  const copyRoomCode = () => {
    navigator.clipboard?.writeText(tableState.roomCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return html`
    <div className="min-h-screen bg-[#06130e] text-slate-100 flex flex-col justify-between p-2 sm:p-3 select-none">
      <header className="max-w-4xl w-full mx-auto flex flex-wrap items-center justify-between gap-1.5 bg-slate-900/95 border border-slate-800 rounded-xl px-2.5 py-1.5 shadow">
        <div className="flex items-center gap-1.5">
          <button
            onClick=${copyRoomCode}
            className="px-2 py-0.5 rounded bg-slate-950 border border-emerald-500/40 text-[11px] font-mono cursor-pointer hover:bg-slate-900"
          >
            Code: <span className="text-emerald-400 font-bold">${tableState.roomCode}</span>
            <span className="text-[9px] text-slate-400 ml-1">${copiedCode ? "✓" : "📋"}</span>
          </button>
          <span className=${`px-2 py-0.5 rounded border text-[11px] font-bold ${activeVariant.badgeColor}`}>
            ${activeVariant.shortName}
          </span>
          <span className="text-[10px] text-emerald-400/80 hidden sm:inline">● ${syncStatus}</span>
        </div>

        <div className="flex items-center gap-1">
          <button onClick=${() => setActiveModal("SETTINGS")} className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold border border-slate-700 cursor-pointer">
            ⚙ Game
          </button>
          <button onClick=${() => setActiveModal("LEDGER")} className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold border border-slate-700 cursor-pointer">
            💰 Ledger
          </button>
          <button onClick=${openStatsModal} className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold border border-slate-700 cursor-pointer">
            🏆 Stats
          </button>
          <button onClick=${() => setActiveModal("FAIRNESS")} className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold border border-slate-700 cursor-pointer">
            🛡
          </button>
          <button onClick=${onLeaveRoom} className="px-2 py-1 rounded bg-rose-950/60 hover:bg-rose-900/70 text-[11px] text-rose-200 border border-rose-800/60 cursor-pointer">
            Exit
          </button>
        </div>
      </header>

      ${canDealNow && html`
        <div className="max-w-4xl w-full mx-auto mt-1.5 flex flex-wrap items-center justify-center gap-1">
          ${Object.values(VARIANTS).map(
            (v) => html`
              <button
                key=${v.id}
                onClick=${() => onSwitchVariant(v.id)}
                className=${`px-2.5 py-0.5 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                  tableState.variant === v.id
                    ? "bg-emerald-500 text-slate-950 border-emerald-400"
                    : "bg-slate-900/90 text-slate-300 border-slate-700 hover:border-slate-500"
                }`}
              >
                ${v.shortName}
              </button>
            `
          )}
        </div>
      `}

      <main className="max-w-4xl w-full mx-auto my-1.5 flex-1 flex flex-col justify-between bg-gradient-to-b from-[#0e442e] via-[#0b3826] to-[#08291b] border-4 border-[#2b1d12] rounded-[2rem] p-2.5 sm:p-5 shadow-[inset_0_0_50px_rgba(0,0,0,0.65)]">
        <div className="flex justify-center">
          <${SeatPod}
            seat=${topSeat}
            isDealer=${tableState.dealerIndex === topSeat?.index}
            isTurn=${tableState.turnIndex === topSeat?.index}
            isShowdown=${tableState.stage === "SHOWDOWN"}
            isMe=${false}
          />
        </div>

        <div className="flex items-center justify-between gap-2 my-1">
          <${SeatPod}
            seat=${leftSeat}
            isDealer=${tableState.dealerIndex === leftSeat?.index}
            isTurn=${tableState.turnIndex === leftSeat?.index}
            isShowdown=${tableState.stage === "SHOWDOWN"}
            isMe=${false}
          />
          <${SeatPod}
            seat=${rightSeat}
            isDealer=${tableState.dealerIndex === rightSeat?.index}
            isTurn=${tableState.turnIndex === rightSeat?.index}
            isShowdown=${tableState.stage === "SHOWDOWN"}
            isMe=${false}
          />
        </div>

        <div className="flex flex-col items-center justify-center space-y-1.5 my-1">
          <div className="px-3.5 py-1 rounded-full bg-black/50 border border-amber-400/40 text-amber-300 font-extrabold text-xs sm:text-sm shadow">
            POT: $${tableState.pot}
          </div>

          <div className="flex items-center justify-center gap-1 sm:gap-1.5">
            ${tableState.burnPile.length > 0 && html`
              <div className="mr-1 flex flex-col items-center opacity-85">
                <div className="w-7 h-10 rounded bg-red-950 border border-red-400/40 flex items-center justify-center text-[9px] font-bold text-red-200">
                  🔥${tableState.burnPile.length}
                </div>
              </div>
            `}
            ${[0, 1, 2, 3, 4].map((slot) => {
              const card = tableState.board[slot];
              return card
                ? html`<${PlayingCard} key=${card.id} card=${card} />`
                : html`<div key=${slot} className="card-lg shrink-0 border border-dashed border-emerald-300/25 bg-black/20" />`;
            })}
          </div>

          <div className="text-center text-[11px] text-emerald-100/95 bg-black/40 px-3 py-0.5 rounded-full max-w-md">
            ${tableState.statusBanner}
          </div>
        </div>

        <div className="flex justify-center mt-1">
          <${SeatPod}
            seat=${bottomSeat}
            isDealer=${tableState.dealerIndex === mySeatIndex}
            isTurn=${tableState.turnIndex === mySeatIndex}
            isShowdown=${tableState.stage === "SHOWDOWN"}
            isMe=${true}
            liveHandName=${myLiveHandEval?.name}
          />
        </div>
      </main>

      <footer className="max-w-4xl w-full mx-auto bg-slate-900/95 border border-slate-800 rounded-xl p-2.5 shadow-xl">
        ${canDealNow
          ? html`
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] text-slate-400">
                  <span className="font-semibold text-slate-200">${activeVariant.name}:</span> ${activeVariant.description}
                </div>
                <button
                  onClick=${onStartHand}
                  className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs sm:text-sm shadow-lg shadow-emerald-500/20 transition cursor-pointer ml-auto"
                >
                  Deal Hand #${tableState.handNumber + 1}
                </button>
              </div>
            `
          : isMyTurn
          ? html`
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick=${() => onPlayerAction(mySeatIndex, "FOLD")}
                    className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs sm:text-sm cursor-pointer"
                  >
                    Fold
                  </button>
                  ${toCallAmount === 0
                    ? html`
                        <button
                          onClick=${() => onPlayerAction(mySeatIndex, "CHECK")}
                          className="px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs sm:text-sm cursor-pointer"
                        >
                          Check
                        </button>
                      `
                    : html`
                        <button
                          onClick=${() => onPlayerAction(mySeatIndex, "CALL")}
                          className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs sm:text-sm cursor-pointer"
                        >
                          Call $${Math.min(bottomSeat.chips, toCallAmount)}
                        </button>
                      `}
                </div>

                ${bottomSeat.chips > toCallAmount && html`
                  <div className="flex items-center gap-2 flex-1 justify-end">
                    <input
                      type="range"
                      min=${Math.min(bottomSeat.chips + bottomSeat.currentBet, tableState.currentBet + tableState.minRaise)}
                      max=${bottomSeat.chips + bottomSeat.currentBet}
                      step=${tableState.smallBlind}
                      value=${customRaise}
                      onChange=${(e) => setCustomRaise(Number(e.target.value))}
                      className="w-24 sm:w-36 accent-amber-400"
                    />
                    <button
                      onClick=${() => onPlayerAction(mySeatIndex, "RAISE", customRaise)}
                      className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs sm:text-sm cursor-pointer"
                    >
                      Raise $${customRaise}
                    </button>
                  </div>
                `}
              </div>
            `
          : html`
              <div className="text-center text-xs text-slate-400 py-1">
                Waiting for <span className="text-white font-semibold">${tableState.seats[tableState.turnIndex]?.name || "..."}</span>...
              </div>
            `}
      </footer>

      ${activeModal === "SETTINGS" && html`
        <${ModalShell} title="Game Variant & Blinds" onClose=${() => setActiveModal(null)}>
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-1.5">
              ${Object.values(VARIANTS).map(
                (v) => html`
                  <button
                    key=${v.id}
                    onClick=${() => { onSwitchVariant(v.id); setActiveModal(null); }}
                    className=${`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                      tableState.variant === v.id
                        ? "bg-emerald-500/20 border-emerald-400 text-white"
                        : "bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600"
                    }`}
                  >
                    <div className="font-bold text-xs sm:text-sm">${v.name}</div>
                    <div className="text-[11px] text-slate-400">${v.description}</div>
                  </button>
                `
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div>
                <label className="text-xs text-slate-400">Small Blind ($)</label>
                <input
                  type="number"
                  value=${tableState.smallBlind}
                  onChange=${(e) => onUpdateBlinds(Math.max(1, Number(e.target.value)), Math.max(2, Number(e.target.value) * 2))}
                  className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Big Blind ($)</label>
                <input
                  type="number"
                  value=${tableState.bigBlind}
                  onChange=${(e) => onUpdateBlinds(tableState.smallBlind, Math.max(2, Number(e.target.value)))}
                  className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-sm"
                />
              </div>
            </div>
          </div>
        </${ModalShell}>
      `}

      ${activeModal === "LEDGER" && html`
        <${ModalShell} title="Session Chip & Buy-In Ledger" onClose=${() => setActiveModal(null)}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2">Player</th>
                  <th className="py-2">Buy-In</th>
                  <th className="py-2">Stack</th>
                  <th className="py-2">Net +/-</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                ${tableState.seats.map((s) => {
                  if (!s.occupied) return null;
                  const net = s.chips - s.totalBuyIn;
                  return html`
                    <tr key=${s.index} className="border-b border-slate-800/60">
                      <td className="py-2 font-semibold text-white">${s.name}</td>
                      <td className="py-2 text-slate-300">$${s.totalBuyIn}</td>
                      <td className="py-2 font-bold text-amber-300">$${s.chips}</td>
                      <td className=${`py-2 font-bold ${net >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                        ${net >= 0 ? `+$${net}` : `-$${Math.abs(net)}`}
                      </td>
                      <td className="py-2 text-right">
                        <button
                          onClick=${() => onIssueRebuy(s.index, tableState.defaultBuyIn)}
                          className="px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 font-semibold cursor-pointer"
                        >
                          +Rebuy
                        </button>
                      </td>
                    </tr>
                  `;
                })}
              </tbody>
            </table>
          </div>
        </${ModalShell}>
      `}

      ${activeModal === "STATS" && html`
        <${ModalShell} title="Club Career Leaderboard" onClose=${() => setActiveModal(null)}>
          ${loadingBoard
            ? html`<div className="text-xs text-slate-400 py-4 text-center">Loading career stats...</div>`
            : leaderboard.length === 0
            ? html`<div className="text-xs text-slate-400 py-4 text-center">Sign in with Google and complete a hand to populate career stats!</div>`
            : html`
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2">Player</th>
                        <th className="py-2">Hands</th>
                        <th className="py-2">VPIP</th>
                        <th className="py-2">PFR</th>
                        <th className="py-2 text-right">All-Time Net</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${leaderboard.map((row) => {
                        const st = row.stats;
                        const vpip = st.handsPlayed > 0 ? Math.round((st.vpipHands / st.handsPlayed) * 100) : 0;
                        const pfr = st.handsPlayed > 0 ? Math.round((st.pfrHands / st.handsPlayed) * 100) : 0;
                        return html`
                          <tr key=${row.uid} className="border-b border-slate-800/60">
                            <td className="py-2 font-bold text-white">${row.displayName}</td>
                            <td className="py-2 text-slate-300">${st.handsPlayed}</td>
                            <td className="py-2 text-sky-300">${vpip}%</td>
                            <td className="py-2 text-purple-300">${pfr}%</td>
                            <td className=${`py-2 text-right font-extrabold ${st.netChipsAllTime >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                              ${st.netChipsAllTime >= 0 ? `+$${st.netChipsAllTime}` : `-$${Math.abs(st.netChipsAllTime)}`}
                            </td>
                          </tr>
                        `;
                      })}
                    </tbody>
                  </table>
                </div>
              `}
        </${ModalShell}>
      `}

      ${activeModal === "FAIRNESS" && html`
        <${ModalShell} title="100% Authentic CSPRNG Deck Audit" onClose=${() => setActiveModal(null)}>
          <div className="space-y-2.5 text-xs">
            <p className="text-slate-300 leading-relaxed">
              Uses hardware entropy (<code className="text-emerald-300">crypto.getRandomValues()</code>) with Fisher-Yates shuffle, clockwise single-card dealing, and physical burn cards.
            </p>
            <div className="space-y-2 max-h-56 overflow-y-auto">
              ${tableState.auditLog.length === 0
                ? html`<div className="text-slate-500 italic">Deal a hand to view SHA-256 deck fingerprints.</div>`
                : tableState.auditLog.map(
                    (entry) => html`
                      <div key=${entry.handNumber} className="p-2 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
                        <div className="flex justify-between font-bold text-slate-200">
                          <span>Hand #${entry.handNumber} • ${entry.variant}</span>
                          <span className="text-slate-400">${entry.timestamp}</span>
                        </div>
                        <div className="font-mono text-[10px] text-emerald-400 break-all">
                          SHA-256: ${entry.sha256}
                        </div>
                      </div>
                    `
                  )}
            </div>
          </div>
        </${ModalShell}>
      `}
    </div>
  `;
}
