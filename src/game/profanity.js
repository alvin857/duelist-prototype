// Name filter: keeps profanity and slurs out of player names (account sign-up, Google sign-up, and
// the names used in online rooms). Shared by the client (early warning) and the server (enforced).
//
// A name is normalised first (lower case, look-alike digits and symbols turned into letters,
// separators dropped, repeated letters squeezed) so "F_u_c_k", "fvck", "5h1t" and "shiiit" are
// caught. Then:
//   ANYWHERE  roots that are offensive inside any name ("xXfuckXx")
//   WHOLE     short words that are also parts of everyday words ("ass" in "class", "cum" in
//             "cucumber"), blocked only as the whole name or as a separate part of it (split on
//             _, digits, or a change of case: "Big_Ass", "AssKicker", "ass69")

const LEET = { 0: 'o', 1: 'i', 2: 'z', 3: 'e', 4: 'a', 5: 's', 6: 'g', 7: 't', 8: 'b', 9: 'g', '@': 'a', $: 's', '!': 'i', '|': 'i', '+': 't', '€': 'e', '¡': 'i' };

const ANYWHERE = [
  'fuck', 'fuk', 'fck', 'fvck', 'phuck', 'fuq', 'motherf', 'mthrf', 'shit', 'shyt', 'sh1t', 'bitch', 'biatch', 'b1tch',
  'cunt', 'kunt', 'dick', 'cock', 'pussy', 'puss1', 'penis', 'vagina', 'vulva', 'clit', 'boob', 'tits', 'titty', 'titties',
  'whore', 'slut', 'skank', 'bastard', 'asshole', 'arsehole', 'dumbass', 'jackass', 'dipshit', 'wank', 'jizz', 'cumshot', 'cumslut',
  'blowjob', 'handjob', 'rimjob', 'dildo', 'buttplug', 'anal', 'anus', 'porn', 'p0rn', 'hentai', 'sexy', 'sex',
  'orgasm', 'erection', 'horny', 'milf', 'nude', 'naked', 'rape', 'rapist', 'molest', 'pedo', 'paedo', 'incest', 'bestial',
  'nigg', 'nigga', 'niga', 'nlgg', 'negro', 'faggot', 'fagot', 'fagg', 'dyke', 'tranny', 'retard', 'spastic', 'chink', 'gook',
  'spic', 'wetback', 'beaner', 'kike', 'raghead', 'towelhead', 'coon', 'jigaboo', 'porchmonkey', 'sandnig', 'paki',
  'nazi', 'hitler', 'heilhit', 'siegheil', 'kkk', 'killyourself', 'kys', 'suicide', 'isis', 'terrorist',
];

// Blocked as the whole name or a separate part: too common inside ordinary words otherwise.
const WHOLE = [
  'ass', 'arse', 'butt', 'cum', 'cums', 'fag', 'fags', 'gay', 'homo', 'hoe', 'hoes', 'tit', 'twat', 'prick', 'piss',
  'balls', 'jew', 'jews', 'slag', 'thot', 'turd', 'semen', 'sperm', 'schlong', 'knob', 'bollock', 'bollocks', 'wtf', 'stfu', 'gtfo',
];

// Innocent names the ANYWHERE list would otherwise catch.
const ALLOWED = [
  'scunthorpe', 'cocktail', 'cockpit', 'cockatoo', 'cockroach', 'peacock', 'hancock', 'woodcock', 'shiitake', 'shitake', 'dickens',
  'analog', 'analys', 'canal', 'banal', 'manus', 'janus', 'pakistan', 'spice', 'spicy', 'spick', 'auspic', 'despic', 'conspic', 'suspic',
  'sussex', 'essex', 'middlesex', 'sextant', 'sextet', 'grape', 'drape', 'scrape', 'trape', 'parapet', 'therapist', 'raccoon',
  'cocoon', 'tycoon', 'crisis', 'nazir',
];

const squeeze = (s) => s.replace(/(.)\1+/g, '$1');
function normal(s) {
  const t = String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  return [...t].map((c) => LEET[c] ?? c).join('').replace(/[^a-z]/g, '');
}
// The name's parts: split on _ . - spaces, digits and lower→upper case changes.
function parts(s) {
  return String(s).replace(/([a-z])([A-Z])/g, '$1 $2').split(/[^A-Za-z]+/).map((p) => p.toLowerCase()).filter(Boolean);
}

// Does the name contain profanity?
export function isProfane(name) {
  const n = normal(name);
  if (!n) return false;
  const strip = (f) => ALLOWED.reduce((x, ok) => x.split(ok).join('~').split(squeeze(ok)).join('~'), f);
  const forms = [strip(n), strip(squeeze(n))];
  if (ANYWHERE.some((w) => forms.some((f) => f.includes(w)))) return true;
  const ws = new Set(WHOLE);
  const whole = [normal(name), squeeze(normal(name)), ...parts(name).flatMap((p) => [normal(p), squeeze(normal(p))])];
  return whole.some((p) => ws.has(p));
}

export const PROFANE_NAME = 'That name isn’t allowed. Please pick another.';
