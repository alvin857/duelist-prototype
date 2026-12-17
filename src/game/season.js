// The time of year, by the player's own clock. The market street dresses for it.
export const winter = (d = new Date()) => [11, 0, 1].includes(d.getMonth()); // December to February
