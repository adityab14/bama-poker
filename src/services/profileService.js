import { db, ref, get, set, update } from "../config/firebase.js";

const DEFAULT_STATS = {
  handsPlayed: 0,
  handsWon: 0,
  vpipHands: 0,
  pfrHands: 0,
  biggestPotWon: 0,
  netChipsAllTime: 0,
};

export async function ensureUserProfile(firebaseUser) {
  if (!firebaseUser) return null;
  const userRef = ref(db, `users/${firebaseUser.uid}`);
  const snap = await get(userRef);

  if (snap.exists()) {
    const existing = snap.val();
    const merged = {
      uid: firebaseUser.uid,
      displayName: existing.displayName || firebaseUser.displayName || "Player",
      photoURL: firebaseUser.photoURL || existing.photoURL || "",
      email: firebaseUser.email || "",
      stats: { ...DEFAULT_STATS, ...(existing.stats || {}) },
    };
    await update(userRef, {
      photoURL: merged.photoURL,
      lastSeenAt: Date.now(),
    });
    return merged;
  }

  const newProfile = {
    uid: firebaseUser.uid,
    displayName: firebaseUser.displayName || "Player",
    photoURL: firebaseUser.photoURL || "",
    email: firebaseUser.email || "",
    createdAt: Date.now(),
    lastSeenAt: Date.now(),
    stats: { ...DEFAULT_STATS },
  };
  await set(userRef, newProfile);
  return newProfile;
}

export async function updateCustomNickname(uid, newName) {
  if (!uid || !newName.trim()) return;
  await update(ref(db, `users/${uid}`), { displayName: newName.trim() });
}

export async function recordHandStatsForPlayers(handSummary) {
  for (const item of handSummary) {
    if (!item.uid || item.uid.startsWith("bot_") || item.uid.startsWith("guest_")) continue;
    try {
      const statsRef = ref(db, `users/${item.uid}/stats`);
      const snap = await get(statsRef);
      const prev = snap.exists() ? { ...DEFAULT_STATS, ...snap.val() } : { ...DEFAULT_STATS };

      await set(statsRef, {
        handsPlayed: prev.handsPlayed + 1,
        handsWon: prev.handsWon + (item.wonAmount > 0 ? 1 : 0),
        vpipHands: prev.vpipHands + (item.vpip ? 1 : 0),
        pfrHands: prev.pfrHands + (item.pfr ? 1 : 0),
        biggestPotWon: Math.max(prev.biggestPotWon, item.wonAmount || 0),
        netChipsAllTime: prev.netChipsAllTime + (item.netDelta || 0),
      });
    } catch (e) {
      console.error("Failed updating stats for", item.uid, e);
    }
  }
}

export async function fetchClubLeaderboard() {
  const snap = await get(ref(db, "users"));
  if (!snap.exists()) return [];
  const raw = snap.val();
  return Object.values(raw)
    .map((u) => ({
      uid: u.uid,
      displayName: u.displayName || "Player",
      photoURL: u.photoURL || "",
      stats: { ...DEFAULT_STATS, ...(u.stats || {}) },
    }))
    .sort((a, b) => b.stats.netChipsAllTime - a.stats.netChipsAllTime);
}
