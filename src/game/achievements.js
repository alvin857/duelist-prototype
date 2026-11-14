// Achievements (v31): badges on the profile, unlocked by what an account has done. The account
// server works out the facts (achievementFacts in server/accounts.js) and which are unlocked; the
// client draws the badges.
//   facts: { kos, wins, onlineMatches, weapons, cosmetics, level, friends, winWeapons, flawless,
//            teamWins, bestStreak, peakTier (index into seasons.js TIERS, -1: none), gifts }

export const ACHIEVEMENTS = [
  { id: 'firstKo', name: 'First Blood', icon: '🗡️', desc: 'Score your first K.O.', test: (f) => f.kos >= 1 },
  { id: 'brawler', name: 'Brawler', icon: '👊', desc: 'Score 100 K.O.s', test: (f) => f.kos >= 100 },
  { id: 'warlord', name: 'Warlord', icon: '⚔️', desc: 'Score 1,000 K.O.s', test: (f) => f.kos >= 1000 },
  { id: 'champion', name: 'Champion', icon: '🏆', desc: 'Win 10 matches', test: (f) => f.wins >= 10 },
  { id: 'conqueror', name: 'Conqueror', icon: '👑', desc: 'Win 100 matches', test: (f) => f.wins >= 100 },
  { id: 'flawless', name: 'Flawless', icon: '💎', desc: 'Win a round without taking any damage', test: (f) => f.flawless >= 1 },
  { id: 'weaponMaster', name: 'Weapon Master', icon: '🎯', desc: 'Win with 20 different weapons', test: (f) => f.winWeapons >= 20 },
  { id: 'arsenal', name: 'Arsenal', icon: '🛡️', desc: 'Own 20 weapons', test: (f) => f.weapons >= 20 },
  { id: 'fashionista', name: 'Fashionista', icon: '🎩', desc: 'Own 15 cosmetics', test: (f) => f.cosmetics >= 15 },
  { id: 'onlineWarrior', name: 'Online Warrior', icon: '🌐', desc: 'Finish 50 online matches', test: (f) => f.onlineMatches >= 50 },
  { id: 'social', name: 'Social Butterfly', icon: '🦋', desc: 'Have 5 friends', test: (f) => f.friends >= 5 },
  { id: 'partyAnimal', name: 'Party Animal', icon: '🎉', desc: 'Win 10 Teams matches online', test: (f) => f.teamWins >= 10 },
  { id: 'generous', name: 'Generous', icon: '🎁', desc: 'Gift a cosmetic to a friend', test: (f) => f.gifts >= 1 },
  { id: 'dedicated', name: 'Dedicated', icon: '🔥', desc: 'Keep a 7-day login streak', test: (f) => f.bestStreak >= 7 },
  { id: 'level10', name: 'Rising Star', icon: '⭐', desc: 'Reach level 10', test: (f) => f.level >= 10 },
  { id: 'level25', name: 'Veteran', icon: '🌟', desc: 'Reach level 25', test: (f) => f.level >= 25 },
  { id: 'level50', name: 'Legend', icon: '💫', desc: 'Reach level 50', test: (f) => f.level >= 50 },
  { id: 'gold', name: 'Gold Rank', icon: '🥇', desc: 'Reach Gold in a ranked season', test: (f) => f.peakTier >= 2 },
  { id: 'diamond', name: 'Diamond Rank', icon: '💠', desc: 'Reach Diamond in a ranked season', test: (f) => f.peakTier >= 4 },
];
export const ACHIEVEMENT = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

// The ids unlocked by these facts.
export const unlocked = (facts) => ACHIEVEMENTS.filter((a) => a.test(facts)).map((a) => a.id);
