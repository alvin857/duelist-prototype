// Invite a Friend (v29): every account has an invite code. A new player who enters a friend's code
// (Account tab, or the ?invite=CODE link) is linked to them, and once both reach INVITE_LEVEL they
// each get INVITE_COINS coins and the Friendship Charm (INVITE_CHARM). Paid by the account server.

export const INVITE_LEVEL = 10;
export const INVITE_COINS = 1000;
export const INVITE_CHARM = 'friendshipCharm';
// Codes: 6 characters without look-alikes (no 0/O, 1/I/L).
export const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LEN = 6;
export const cleanCode = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
export const inviteLink = (site, code) => `${site.replace(/\/$/, '')}/?invite=${code}`;
