// לוגיקת ניקוד של יאצי: פונקציות טהורות בלבד (בלי DOM ובלי Firebase).
// בלי בונוס יאצי נוסף ובלי חוקי ג'וקר. ניקוד מקסימלי: 375.

export const UPPER_BONUS_THRESHOLD = 63;
export const UPPER_BONUS = 35;
export const MAX_SCORE = 375;

export const CATEGORIES = [
  { key: "ones",          label: "אחדות",    section: "upper", face: 1 },
  { key: "twos",          label: "שתיים",    section: "upper", face: 2 },
  { key: "threes",        label: "שלשות",    section: "upper", face: 3 },
  { key: "fours",         label: "רביעיות",  section: "upper", face: 4 },
  { key: "fives",         label: "חמישיות",  section: "upper", face: 5 },
  { key: "sixes",         label: "שישיות",   section: "upper", face: 6 },
  { key: "threeOfAKind",  label: "שלישייה",  section: "lower" },
  { key: "fourOfAKind",   label: "רביעייה",  section: "lower" },
  { key: "fullHouse",     label: "פול האוס", section: "lower" },
  { key: "smallStraight", label: "רצף קטן",  section: "lower" },
  { key: "largeStraight", label: "רצף גדול", section: "lower" },
  { key: "yahtzee",       label: "יאצי",     section: "lower" },
  { key: "chance",        label: "צ'אנס",    section: "lower" },
];

const BY_KEY = Object.fromEntries(CATEGORIES.map((c) => [c.key, c]));

/** מערך של 7 מקומות: counts[v] הוא מספר הקוביות שמראות את הערך v (אינדקס 0 לא בשימוש). */
export function counts(dice) {
  const c = [0, 0, 0, 0, 0, 0, 0];
  for (const d of dice) c[d]++;
  return c;
}

export function sum(dice) {
  return dice.reduce((a, b) => a + b, 0);
}

function hasRun(dice, length) {
  const set = new Set(dice);
  for (let start = 1; start + length - 1 <= 6; start++) {
    let ok = true;
    for (let v = start; v < start + length; v++) {
      if (!set.has(v)) { ok = false; break; }
    }
    if (ok) return true;
  }
  return false;
}

/** הניקוד שמשבצת `key` הייתה נותנת עבור 5 הקוביות `dice` (ערכים 1–6). */
export function scoreCategory(key, dice) {
  const cat = BY_KEY[key];
  if (!cat) throw new Error(`Unknown category: ${key}`);
  const c = counts(dice);
  const maxSame = Math.max(...c);

  if (cat.section === "upper") return c[cat.face] * cat.face;

  switch (key) {
    case "threeOfAKind":  return maxSame >= 3 ? sum(dice) : 0;
    case "fourOfAKind":   return maxSame >= 4 ? sum(dice) : 0;
    case "fullHouse":     return c.includes(3) && c.includes(2) ? 25 : 0;
    case "smallStraight": return hasRun(dice, 4) ? 30 : 0;
    case "largeStraight": return hasRun(dice, 5) ? 40 : 0;
    case "yahtzee":       return maxSame === 5 ? 50 : 0;
    case "chance":        return sum(dice);
  }
}

/** תצוגה מקדימה לכל המשבצות הפנויות: { key: points }. */
export function previewScores(sheet, dice) {
  const out = {};
  for (const { key } of CATEGORIES) {
    if (sheet[key] == null) out[key] = scoreCategory(key, dice);
  }
  return out;
}

/** גיליון ריק: לכל משבצת הערך null. */
export function emptySheet() {
  return Object.fromEntries(CATEGORIES.map((c) => [c.key, null]));
}

export function upperSubtotal(sheet) {
  return CATEGORIES.filter((c) => c.section === "upper")
    .reduce((t, c) => t + (sheet[c.key] ?? 0), 0);
}

export function upperBonus(sheet) {
  return upperSubtotal(sheet) >= UPPER_BONUS_THRESHOLD ? UPPER_BONUS : 0;
}

export function lowerSubtotal(sheet) {
  return CATEGORIES.filter((c) => c.section === "lower")
    .reduce((t, c) => t + (sheet[c.key] ?? 0), 0);
}

export function totalScore(sheet) {
  return upperSubtotal(sheet) + upperBonus(sheet) + lowerSubtotal(sheet);
}

export function isGameOver(sheet) {
  return CATEGORIES.every((c) => sheet[c.key] != null);
}
