import React, { useState } from "https://esm.sh/react@18.3.1";
import htm from "https://esm.sh/htm@3.1.1";
import { loginWithGoogle, signOut, auth } from "../config/firebase.js";
import { updateCustomNickname } from "../services/profileService.js";

const html = htm.bind(React.createElement);

export function LoginGate({
  userProfile,
  onProfileUpdated,
  onGuestContinue,
  onCreateRoom,
  onJoinRoom,
  isBusy,
}) {
  const [roomCodeInput, setRoomCodeInput] = useState("");
  const [guestName, setGuestName] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState(userProfile?.displayName || "");
  const [authError, setAuthError] = useState("");

  const handleGoogleSignIn = async () => {
    setAuthError("");
    try {
      await loginWithGoogle();
    } catch (err) {
      setAuthError(err.message || "Google sign-in failed. Make sure your domain is authorized in Firebase.");
    }
  };

  const saveNickname = async () => {
    if (!userProfile?.uid || !nicknameDraft.trim()) return;
    await updateCustomNickname(userProfile.uid, nicknameDraft.trim());
    onProfileUpdated({ ...userProfile, displayName: nicknameDraft.trim() });
    setEditingName(false);
  };

  if (!userProfile) {
    return html`
      <div className="min-h-screen bg-[#071510] text-slate-100 flex items-center justify-center p-3">
        <div className="max-w-md w-full bg-slate-900/95 border border-emerald-500/30 rounded-2xl p-6 shadow-2xl space-y-5">
          <div className="text-center space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
              <span>♠ ♥ ♦ ♣</span>
              <span>BAMA Poker Club</span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white pt-1">
              Sign In to Your Seat
            </h1>
            <p className="text-xs text-slate-400">
              Locks your table seat across refreshes & tracks lifetime VPIP, PFR & bankroll stats.
            </p>
          </div>

          <button
            onClick=${handleGoogleSignIn}
            className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-sm shadow-lg flex items-center justify-center gap-2.5 transition cursor-pointer"
          >
            <span className="text-base font-black text-blue-600">G</span>
            <span>Continue with Google</span>
          </button>

          ${authError && html`
            <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs">
              ${authError}
            </div>
          `}

          <div className="border-t border-slate-800 pt-4 space-y-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Or Quick Guest Mode (No Stats Saved)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value=${guestName}
                onChange=${(e) => setGuestName(e.target.value)}
                placeholder="Enter nickname"
                className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-sm focus:outline-none focus:border-emerald-400"
              />
              <button
                onClick=${() => onGuestContinue(guestName.trim() || "Guest")}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-semibold text-xs cursor-pointer"
              >
                Play as Guest
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  const stats = userProfile.stats || {};
  const winPct = stats.handsPlayed > 0 ? Math.round((stats.handsWon / stats.handsPlayed) * 100) : 0;
  const vpipPct = stats.handsPlayed > 0 ? Math.round((stats.vpipHands / stats.handsPlayed) * 100) : 0;
  const pfrPct = stats.handsPlayed > 0 ? Math.round((stats.pfrHands / stats.handsPlayed) * 100) : 0;
  const isGuest = userProfile.uid.startsWith("guest_");

  return html`
    <div className="min-h-screen bg-[#071510] text-slate-100 flex items-center justify-center p-3">
      <div className="max-w-md w-full bg-slate-900/95 border border-emerald-500/30 rounded-2xl p-5 shadow-2xl space-y-5">
        <div className="flex items-center justify-between bg-slate-950/90 border border-slate-800 rounded-xl p-3">
          <div className="flex items-center gap-3">
            ${userProfile.photoURL
              ? html`<img src=${userProfile.photoURL} alt="Avatar" className="w-10 h-10 rounded-full border border-emerald-400/50" />`
              : html`<div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center font-extrabold text-emerald-300">${userProfile.displayName[0]}</div>`}
            <div>
              ${editingName
                ? html`
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value=${nicknameDraft}
                        onChange=${(e) => setNicknameDraft(e.target.value)}
                        className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-xs text-white w-28"
                      />
                      <button onClick=${saveNickname} className="px-2 py-1 rounded bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer">Save</button>
                    </div>
                  `
                : html`
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-sm text-white">${userProfile.displayName}</span>
                      ${!isGuest && html`
                        <button
                          onClick=${() => { setNicknameDraft(userProfile.displayName); setEditingName(true); }}
                          className="text-[10px] text-slate-400 hover:text-emerald-300 cursor-pointer"
                        >
                          ✎
                        </button>
                      `}
                    </div>
                  `}
              <div className="text-[11px] text-slate-400">
                ${isGuest ? "Guest Session" : "Verified Club Profile"}
              </div>
            </div>
          </div>

          <button
            onClick=${() => (isGuest ? onProfileUpdated(null) : signOut(auth))}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 border border-slate-700 cursor-pointer"
          >
            Sign Out
          </button>
        </div>

        ${!isGuest && html`
          <div className="grid grid-cols-4 gap-1.5 text-center bg-slate-950/70 border border-slate-800/80 rounded-xl p-2.5">
            <div>
              <div className="text-[10px] text-slate-400 uppercase">Hands</div>
              <div className="font-extrabold text-sm text-white">${stats.handsPlayed || 0}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400 uppercase">Win %</div>
              <div className="font-extrabold text-sm text-emerald-400">${winPct}%</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400 uppercase">VPIP / PFR</div>
              <div className="font-extrabold text-sm text-sky-300">${vpipPct}% / ${pfrPct}%</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400 uppercase">Net Chips</div>
              <div className=${`font-extrabold text-sm ${(stats.netChipsAllTime || 0) >= 0 ? "text-amber-300" : "text-rose-400"}`}>
                ${(stats.netChipsAllTime || 0) >= 0 ? `+${stats.netChipsAllTime || 0}` : stats.netChipsAllTime}
              </div>
            </div>
          </div>
        `}

        <div className="space-y-2">
          <button
            disabled=${isBusy}
            onClick=${() => onCreateRoom(false)}
            className="w-full py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-extrabold text-sm shadow-lg shadow-emerald-500/20 transition cursor-pointer"
          >
            ${isBusy ? "Connecting..." : "Create 4-Friend Live Room"}
          </button>
          <button
            disabled=${isBusy}
            onClick=${() => onCreateRoom(true)}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-slate-600 text-white font-semibold text-sm transition cursor-pointer"
          >
            Solo Practice (You + 3 Bots)
          </button>
        </div>

        <div className="border-t border-slate-800 pt-3 space-y-2">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
            Join Friend's Room Code
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              maxLength=${6}
              value=${roomCodeInput}
              onChange=${(e) => setRoomCodeInput(e.target.value.toUpperCase())}
              placeholder="e.g. A7K9"
              className="flex-1 px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white uppercase tracking-widest text-sm focus:outline-none focus:border-emerald-400"
            />
            <button
              disabled=${isBusy}
              onClick=${() => onJoinRoom(roomCodeInput.trim().toUpperCase())}
              className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-bold text-sm transition cursor-pointer"
            >
              Join
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}
