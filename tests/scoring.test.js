// הרצה: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CATEGORIES, MAX_SCORE, scoreCategory, previewScores, emptySheet,
  upperSubtotal, upperBonus, totalScore, isGameOver,
} from "../public/scoring.js";

const s = scoreCategory;

test("13 משבצות", () => {
  assert.equal(CATEGORIES.length, 13);
});

test("חלק עליון: סכום הקוביות מאותו מספר", () => {
  const dice = [1, 1, 3, 5, 5];
  assert.equal(s("ones", dice), 2);
  assert.equal(s("twos", dice), 0);
  assert.equal(s("threes", dice), 3);
  assert.equal(s("fours", dice), 0);
  assert.equal(s("fives", dice), 10);
  assert.equal(s("sixes", [6, 6, 6, 6, 6]), 30);
});

test("שלישייה", () => {
  assert.equal(s("threeOfAKind", [3, 3, 3, 2, 6]), 17);
  assert.equal(s("threeOfAKind", [4, 4, 4, 4, 1]), 17); // 4 זהות נחשבות גם שלישייה
  assert.equal(s("threeOfAKind", [1, 1, 2, 2, 3]), 0);
});

test("רביעייה", () => {
  assert.equal(s("fourOfAKind", [5, 5, 5, 5, 2]), 22);
  assert.equal(s("fourOfAKind", [6, 6, 6, 6, 6]), 30);
  assert.equal(s("fourOfAKind", [5, 5, 5, 2, 2]), 0);
});

test("פול האוס", () => {
  assert.equal(s("fullHouse", [2, 2, 3, 3, 3]), 25);
  assert.equal(s("fullHouse", [6, 1, 6, 1, 1]), 25);
  assert.equal(s("fullHouse", [2, 2, 3, 3, 4]), 0);
  assert.equal(s("fullHouse", [4, 4, 4, 4, 1]), 0);
});

test("יאצי אינו פול האוס (אין חוקי ג'וקר)", () => {
  assert.equal(s("fullHouse", [5, 5, 5, 5, 5]), 0);
});

test("רצף קטן", () => {
  assert.equal(s("smallStraight", [1, 2, 3, 4, 6]), 30);
  assert.equal(s("smallStraight", [3, 4, 5, 6, 1]), 30);
  assert.equal(s("smallStraight", [1, 2, 3, 4, 4]), 30); // עם כפילות
  assert.equal(s("smallStraight", [4, 2, 5, 3, 3]), 30); // לא ממוין
  assert.equal(s("smallStraight", [1, 2, 3, 5, 6]), 0);
  assert.equal(s("smallStraight", [1, 1, 2, 2, 3]), 0);
});

test("רצף גדול", () => {
  assert.equal(s("largeStraight", [1, 2, 3, 4, 5]), 40);
  assert.equal(s("largeStraight", [6, 5, 4, 3, 2]), 40);
  assert.equal(s("largeStraight", [1, 2, 3, 4, 6]), 0);
  assert.equal(s("largeStraight", [1, 2, 3, 5, 6]), 0);
});

test("רצף גדול נחשב גם רצף קטן", () => {
  assert.equal(s("smallStraight", [1, 2, 3, 4, 5]), 30);
  assert.equal(s("smallStraight", [2, 3, 4, 5, 6]), 30);
});

test("יאצי", () => {
  assert.equal(s("yahtzee", [4, 4, 4, 4, 4]), 50);
  assert.equal(s("yahtzee", [4, 4, 4, 4, 3]), 0);
});

test("צ'אנס", () => {
  assert.equal(s("chance", [1, 2, 3, 4, 6]), 16);
  assert.equal(s("chance", [6, 6, 6, 6, 6]), 30);
});

test("משבצת לא מוכרת זורקת שגיאה", () => {
  assert.throws(() => s("bogus", [1, 1, 1, 1, 1]));
});

test("תצוגה מקדימה רק למשבצות פנויות", () => {
  const sheet = emptySheet();
  sheet.chance = 20;
  const p = previewScores(sheet, [2, 2, 2, 3, 3]);
  assert.equal(p.chance, undefined);
  assert.equal(p.fullHouse, 25);
  assert.equal(p.twos, 6);
  assert.equal(Object.keys(p).length, 12);
});

function sheetWithUpper(values) {
  const sheet = emptySheet();
  ["ones", "twos", "threes", "fours", "fives", "sixes"].forEach((k, i) => { sheet[k] = values[i]; });
  return sheet;
}

test("בונוס: 62 בלי בונוס, 63 עם בונוס", () => {
  const s62 = sheetWithUpper([2, 6, 9, 12, 15, 18]); // 62
  assert.equal(upperSubtotal(s62), 62);
  assert.equal(upperBonus(s62), 0);

  const s63 = sheetWithUpper([3, 6, 9, 12, 15, 18]); // 63
  assert.equal(upperSubtotal(s63), 63);
  assert.equal(upperBonus(s63), 35);
  assert.equal(totalScore(s63), 63 + 35);
});

test("גיליון מקסימלי = 375", () => {
  const sheet = {
    ones: s("ones", [1, 1, 1, 1, 1]),
    twos: s("twos", [2, 2, 2, 2, 2]),
    threes: s("threes", [3, 3, 3, 3, 3]),
    fours: s("fours", [4, 4, 4, 4, 4]),
    fives: s("fives", [5, 5, 5, 5, 5]),
    sixes: s("sixes", [6, 6, 6, 6, 6]),
    threeOfAKind: s("threeOfAKind", [6, 6, 6, 6, 6]),
    fourOfAKind: s("fourOfAKind", [6, 6, 6, 6, 6]),
    fullHouse: s("fullHouse", [6, 6, 6, 5, 5]),
    smallStraight: s("smallStraight", [1, 2, 3, 4, 5]),
    largeStraight: s("largeStraight", [2, 3, 4, 5, 6]),
    yahtzee: s("yahtzee", [6, 6, 6, 6, 6]),
    chance: s("chance", [6, 6, 6, 6, 6]),
  };
  assert.equal(isGameOver(sheet), true);
  assert.equal(totalScore(sheet), MAX_SCORE);
  assert.equal(MAX_SCORE, 375);
});

test("גיליון ריק", () => {
  const sheet = emptySheet();
  assert.equal(totalScore(sheet), 0);
  assert.equal(isGameOver(sheet), false);
});
