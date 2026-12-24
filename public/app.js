import { firebaseConfig } from "./firebase-config.js";
import {
  CATEGORIES, emptySheet, scoreCategory, upperSubtotal, upperBonus,
  totalScore, isGameOver, UPPER_BONUS_THRESHOLD,
} from "./scoring.js";

// ===== קבועים =====
const FIREBASE_VERSION = "13.5.0";
const FIREBASE_CDN = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;
const NICK_KEY = "yahtzee.nickname";
const PENDING_KEY = "yahtzee.pendingScores"; // תוצאות ששוחקו בלי אינטרנט: [{ nickname, score }]
const NICK_MIN = 2;
const NICK_MAX = 20;

// ===== עזרים =====
const $ = (sel) => document.querySelector(sel);
const isOffline = () => navigator.onLine === false; // מצב טיסה / אין רשת

function showScreen(name) {
  document.querySelectorAll(".screen").forEach((s) => {
    s.classList.toggle("active", s.id === `screen-${name}`);
  });
  window.scrollTo(0, 0);
}

// ===== Firebase (טעינה עצלה מה-CDN) =====
let fbPromise = null;

function isConfigured() {
  return Object.values(firebaseConfig).every((v) => v && !String(v).includes("REPLACE_ME"));
}

function getFirebase() {
  if (!fbPromise) {
    fbPromise = (async () => {
      if (!isConfigured()) throw new Error("not-configured");
      const [appMod, authMod, fsMod] = await Promise.all([
        import(`${FIREBASE_CDN}/firebase-app.js`),
        import(`${FIREBASE_CDN}/firebase-auth.js`),
        import(`${FIREBASE_CDN}/firebase-firestore.js`),
      ]);
      const app = appMod.initializeApp(firebaseConfig);
      const auth = authMod.getAuth(app);
      await auth.authStateReady(); // לשחזר משתמש אנונימי קיים במקום ליצור uid חדש
      return { auth, db: fsMod.getFirestore(app), authMod, fsMod };
    })();
    fbPromise.catch(() => { fbPromise = null; }); // לאפשר ניסיון חוזר
  }
  return fbPromise;
}

async function signIn() {
  const fb = await getFirebase();
  if (fb.auth.currentUser) return fb.auth.currentUser;
  const cred = await fb.authMod.signInAnonymously(fb.auth);
  return cred.user;
}

// ===== מצב =====
const session = { nickname: "", uid: null, lastSavedId: null };

// ===== כניסה =====
function validateNickname(raw) {
  const nick = raw.trim();
  const len = Array.from(nick).length; // ספירת תווים אמיתית (גם אימוג'י נספר כתו אחד)
  if (len < NICK_MIN) return { ok: false, msg: `הכינוי צריך להכיל לפחות ${NICK_MIN} תווים.` };
  if (len > NICK_MAX) return { ok: false, msg: `הכינוי יכול להכיל עד ${NICK_MAX} תווים.` };
  return { ok: true, nick };
}

function loadNickname() {
  try { return localStorage.getItem(NICK_KEY) || ""; } catch { return ""; }
}
function saveNickname(nick) {
  try { localStorage.setItem(NICK_KEY, nick); } catch { /* מצב פרטי */ }
}

function showLoginError(msg) {
  const el = $("#login-error");
  el.textContent = msg;
  el.hidden = !msg;
}

async function onLoginSubmit(e) {
  e.preventDefault();
  const result = validateNickname($("#nickname").value);
  if (!result.ok) { showLoginError(result.msg); return; }
  showLoginError("");

  session.nickname = result.nick;
  saveNickname(result.nick);

  // בלי אינטרנט משחקים בלי להתחבר; התוצאה תישמר בטלפון ותעלה אחר כך
  if (isOffline()) { startGame(); return; }

  const btn = $("#login-submit");
  btn.disabled = true;
  btn.textContent = "מתחבר…";
  try {
    const user = await signIn();
    session.uid = user.uid;
    startGame();
  } catch (err) {
    console.error(err);
    if (isOffline()) { startGame(); return; } // החיבור נפל באמצע ההתחברות
    showLoginError(err.message === "not-configured"
      ? "המשחק עדיין לא מחובר ל-Firebase (חסרות הגדרות)."
      : "ההתחברות נכשלה. כדאי לבדוק את החיבור לאינטרנט ולנסות שוב.");
  } finally {
    btn.disabled = false;
    btn.textContent = "יאללה, משחקים!";
  }
}

function goLogin() {
  $("#nickname").value = session.nickname || loadNickname();
  showLoginError("");
  showScreen("login");
  $("#nickname").focus();
}

// ===== משחק =====
const MAX_ROLLS = 3;
const TOTAL_TURNS = CATEGORIES.length; // 13
const ROLL_ANIM_MS = 500;

// מיקומי הנקודות בגריד 3×3 (תאים 1–9) לכל ערך
const PIPS = {
  1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9],
};

const CAT_HINTS = {
  threeOfAKind: "3 זהות: סכום הקוביות",
  fourOfAKind: "4 זהות: סכום הקוביות",
  fullHouse: "שלוש ועוד שתיים: 25",
  smallStraight: "4 עוקבים: 30",
  largeStraight: "5 עוקבים: 40",
  yahtzee: "5 זהות: 50",
  chance: "סכום הקוביות",
};

const game = {
  dice: [1, 1, 1, 1, 1],
  held: [false, false, false, false, false],
  rollsUsed: 0,
  turn: 1,
  sheet: emptySheet(),
  animating: false,
  lastFilled: null,
};

const randomFace = () => 1 + Math.floor(Math.random() * 6);

function startGame() {
  game.dice = [1, 1, 1, 1, 1];
  game.held = [false, false, false, false, false];
  game.rollsUsed = 0;
  game.turn = 1;
  game.sheet = emptySheet();
  game.animating = false;
  game.lastFilled = null;
  $("#player-name").textContent = session.nickname;
  buildBoard();
  render();
  showScreen("game");
}

function buildBoard() {
  // קוביות
  const diceEl = $("#dice");
  diceEl.replaceChildren();
  for (let i = 0; i < 5; i++) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "die";
    b.dataset.index = i;
    b.addEventListener("click", () => toggleHold(i));
    diceEl.append(b);
  }
  // שורות הטבלה
  for (const section of ["upper", "lower"]) {
    const body = $(`#sheet-${section}`);
    body.replaceChildren();
    for (const cat of CATEGORIES.filter((c) => c.section === section)) {
      const tr = document.createElement("tr");
      tr.dataset.key = cat.key;
      const th = document.createElement("th");
      th.scope = "row";
      th.textContent = cat.label;
      if (CAT_HINTS[cat.key]) {
        const hint = document.createElement("span");
        hint.className = "cat-hint";
        hint.textContent = CAT_HINTS[cat.key];
        th.append(hint);
      }
      const td = document.createElement("td");
      const slot = document.createElement("button");
      slot.type = "button";
      slot.className = "slot";
      slot.addEventListener("click", () => chooseCategory(cat.key));
      td.append(slot);
      tr.append(th, td);
      body.append(tr);
    }
  }
}

function renderDie(btn, face, { blank, held, disabled }) {
  btn.replaceChildren();
  btn.classList.toggle("blank", blank);
  btn.classList.toggle("held", held);
  btn.disabled = disabled;
  btn.setAttribute("aria-pressed", String(held));
  if (blank) {
    btn.setAttribute("aria-label", "קובייה שעדיין לא הוטלה");
    return;
  }
  for (const p of PIPS[face]) {
    const pip = document.createElement("span");
    pip.className = `pip p${p}`;
    btn.append(pip);
  }
  btn.setAttribute("aria-label", `קובייה ${face}${held ? ", מוחזקת" : ""}`);
}

function render() {
  const rolled = game.rollsUsed > 0;
  const rollsLeft = MAX_ROLLS - game.rollsUsed;
  const canHold = rolled && rollsLeft > 0 && !game.animating;

  // קוביות
  document.querySelectorAll("#dice .die").forEach((btn, i) => {
    renderDie(btn, game.dice[i], { blank: !rolled, held: game.held[i], disabled: !canHold });
  });

  // כפתור הטלה ומונה
  $("#roll-btn").disabled = rollsLeft === 0 || game.animating;
  $("#roll-counter").textContent = rollsLeft === 0
    ? "אין הטלות נוספות"
    : `הטלה ${game.rollsUsed + 1} מתוך ${MAX_ROLLS}`;

  // הודעת עזרה
  let hint;
  if (!rolled) hint = "לחצו על \"הטל\" כדי להתחיל את התור.";
  else if (rollsLeft > 0) hint = "לחצו על קובייה כדי להחזיק אותה, או בחרו משבצת בטבלה.";
  else hint = "נגמרו ההטלות. בחרו משבצת בטבלה.";
  $("#hint").textContent = hint;

  // טבלה
  for (const cat of CATEGORIES) {
    const tr = document.querySelector(`tr[data-key="${cat.key}"]`);
    const slot = tr.querySelector(".slot");
    const filled = game.sheet[cat.key] != null;
    tr.classList.toggle("filled-row", filled);
    tr.classList.toggle("just-filled", game.lastFilled === cat.key);
    slot.className = "slot";
    if (filled) {
      slot.classList.add("filled");
      slot.textContent = game.sheet[cat.key];
      slot.disabled = true;
      slot.setAttribute("aria-label", `${cat.label}: ${game.sheet[cat.key]} (מולא)`);
    } else if (rolled && !game.animating) {
      const pts = scoreCategory(cat.key, game.dice);
      slot.classList.add("preview");
      slot.classList.toggle("zero", pts === 0);
      slot.textContent = pts;
      slot.disabled = false;
      slot.setAttribute("aria-label", `רשום ${pts} ב${cat.label}`);
    } else {
      slot.classList.add("open");
      slot.textContent = "–";
      slot.disabled = true;
      slot.setAttribute("aria-label", `${cat.label}: פנוי`);
    }
  }

  // סכומים
  const upper = upperSubtotal(game.sheet);
  const bonus = upperBonus(game.sheet);
  $("#upper-sum").textContent = upper;
  $("#upper-bonus").textContent = bonus
    ? `+${bonus}`
    : `חסרים ${Math.max(0, UPPER_BONUS_THRESHOLD - upper)}`;
  $("#upper-bonus").classList.toggle("bonus-earned", bonus > 0);
  const total = totalScore(game.sheet);
  $("#total-score").textContent = total;
  $("#current-score").textContent = total;
  $("#turn-num").textContent = Math.min(game.turn, TOTAL_TURNS);
}

function roll() {
  if (game.animating || game.rollsUsed >= MAX_ROLLS) return;
  game.dice = game.dice.map((d, i) => (game.held[i] ? d : randomFace()));
  game.rollsUsed++;
  game.lastFilled = null;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion) { render(); return; }

  game.animating = true;
  render();
  document.querySelectorAll("#dice .die").forEach((btn, i) => {
    if (game.held[i]) return;
    btn.classList.remove("rolling");
    void btn.offsetWidth; // הפעלה מחדש של האנימציה
    btn.classList.add("rolling");
  });
  setTimeout(() => {
    game.animating = false;
    document.querySelectorAll("#dice .die").forEach((b) => b.classList.remove("rolling"));
    render();
  }, ROLL_ANIM_MS);
}

// התחלה מחדש באמצע משחק. משחק שלא הסתיים לא נשמר בלוח המובילים.
function restartGame() {
  if (game.animating) return;
  const started = game.turn > 1 || game.rollsUsed > 0;
  if (started && !window.confirm("להתחיל משחק חדש? הניקוד של המשחק הזה לא יישמר.")) return;
  startGame();
}

function toggleHold(i) {
  if (game.animating || game.rollsUsed === 0 || game.rollsUsed >= MAX_ROLLS) return;
  game.held[i] = !game.held[i];
  render();
}

function chooseCategory(key) {
  if (game.animating || game.rollsUsed === 0 || game.sheet[key] != null) return;
  game.sheet[key] = scoreCategory(key, game.dice);
  game.lastFilled = key;

  if (isGameOver(game.sheet)) {
    render();
    finishGame();
    return;
  }
  game.turn++;
  game.rollsUsed = 0;
  game.held = [false, false, false, false, false];
  render();
}

// ===== סיום ושמירה =====
let pendingSave = null; // { score } כל עוד התוצאה של המשחק האחרון לא נשמרה

function finishGame() {
  const score = totalScore(game.sheet);
  const upper = upperSubtotal(game.sheet);
  const bonus = upperBonus(game.sheet);
  $("#final-score").textContent = score;
  $("#final-breakdown").textContent = bonus
    ? `חלק עליון ${upper} + בונוס ${bonus} 🎉`
    : `חלק עליון ${upper} (בלי בונוס)`;
  pendingSave = { score };
  // השהיה קצרה כדי שיראו את המשבצת האחרונה מתמלאת
  setTimeout(() => {
    showScreen("end");
    saveScore();
  }, 600);
}

async function saveScore() {
  if (!pendingSave) return;
  const status = $("#save-status");
  const retry = $("#save-retry");
  retry.hidden = true;
  status.className = "save-status";

  if (isOffline()) {
    addPending({ nickname: session.nickname, score: pendingSave.score });
    pendingSave = null;
    status.classList.add("ok");
    status.textContent = "אין אינטרנט, התוצאה נשמרה בטלפון ותעלה ללוח המובילים כשתתחברו 📶";
    return;
  }

  status.textContent = "שומר את התוצאה בלוח המובילים…";
  // חיבור איטי (למשל Wi-Fi במטוס): Firebase ממשיך לנסות לבד, רק מעדכנים את ההודעה
  const slow = setTimeout(() => {
    if (pendingSave) status.textContent = "החיבור איטי. התוצאה תישמר ברגע שהחיבור יחזור, אל תסגרו את הדף.";
  }, 12000);
  try {
    const fb = await getFirebase();
    const user = await signIn();
    const { addDoc, collection, serverTimestamp } = fb.fsMod;
    const ref = await addDoc(collection(fb.db, "scores"), {
      uid: user.uid,
      nickname: session.nickname,
      score: pendingSave.score,
      createdAt: serverTimestamp(),
    });
    session.uid = user.uid;
    session.lastSavedId = ref.id;
    pendingSave = null;
    status.classList.add("ok");
    status.textContent = "התוצאה נשמרה בלוח המובילים ✓";
  } catch (err) {
    console.error(err);
    if (isOffline() && pendingSave) { // החיבור נפל באמצע השמירה
      clearTimeout(slow);
      return saveScore();
    }
    status.classList.add("fail");
    status.textContent = "השמירה נכשלה. כדאי לבדוק את החיבור לאינטרנט ולנסות שוב.";
    retry.hidden = false;
  } finally {
    clearTimeout(slow);
  }
}

// ===== תוצאות שממתינות להעלאה (שוחקו בלי אינטרנט) =====
function loadPending() {
  try {
    const list = JSON.parse(localStorage.getItem(PENDING_KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}
function savePending(list) {
  try {
    if (list.length) localStorage.setItem(PENDING_KEY, JSON.stringify(list));
    else localStorage.removeItem(PENDING_KEY);
  } catch { /* מצב פרטי */ }
}
function addPending(item) {
  savePending([...loadPending(), item]);
}

let flushing = false;

/** מעלה ללוח המובילים את כל התוצאות שנשמרו בטלפון, ומוחקת כל אחת אחרי שעלתה. */
async function flushPending() {
  if (flushing || isOffline() || loadPending().length === 0) return;
  flushing = true;
  try {
    const fb = await getFirebase();
    const user = await signIn();
    session.uid = user.uid;
    const { addDoc, collection, serverTimestamp } = fb.fsMod;
    let list;
    while ((list = loadPending()).length > 0) {
      const { nickname, score } = list[0];
      try {
        await addDoc(collection(fb.db, "scores"), {
          uid: user.uid, nickname, score, createdAt: serverTimestamp(),
        });
      } catch (err) {
        // תוצאה שהשרת דוחה תמיד (למשל נתונים פגומים) לא תתקע את כל השאר
        if (err?.code !== "permission-denied" && err?.code !== "invalid-argument") throw err;
        console.error("Dropping invalid pending score", err);
      }
      savePending(loadPending().slice(1));
    }
  } catch (err) {
    console.error(err); // ננסה שוב בפעם הבאה שהאתר ייפתח או שהחיבור יחזור
  } finally {
    flushing = false;
  }
}

// ===== לוח מובילים =====
function formatDate(ts) {
  const d = ts && typeof ts.toDate === "function" ? ts.toDate() : null;
  return d ? d.toLocaleDateString("he-IL", { day: "numeric", month: "numeric", year: "numeric" }) : "";
}

async function showLeaderboard() {
  showScreen("leaderboard");
  const status = $("#lb-status");
  const table = $("#lb-table");
  const body = $("#lb-body");
  $("#lb-play").textContent = session.nickname ? "שחק שוב" : "שחק";
  table.hidden = true;
  body.replaceChildren();
  if (isOffline()) {
    const waiting = loadPending().length;
    status.textContent = "לוח המובילים זמין רק עם אינטרנט 📶" + (waiting
      ? ` (${waiting === 1 ? "תוצאה אחת ממתינה" : `${waiting} תוצאות ממתינות`} להעלאה)`
      : "");
    return;
  }
  status.textContent = "טוען…";
  try {
    await flushPending(); // שהתוצאות מהטיסה יופיעו בטבלה
    const fb = await getFirebase();
    const { collection, query, orderBy, limit, getDocs } = fb.fsMod;
    const snap = await getDocs(query(collection(fb.db, "scores"), orderBy("score", "desc"), limit(10)));
    const myUid = session.uid || fb.auth.currentUser?.uid || null;
    if (snap.docs.length === 0) {
      status.textContent = "עדיין אין תוצאות. היו הראשונים!";
      return;
    }
    snap.docs.forEach((doc, i) => {
      const d = doc.data();
      const tr = document.createElement("tr");
      if (myUid && d.uid === myUid) tr.classList.add("mine");
      if (doc.id === session.lastSavedId) tr.classList.add("latest");
      const cells = [
        i < 3 ? ["🥇", "🥈", "🥉"][i] : String(i + 1),
        d.nickname,
        String(d.score),
        formatDate(d.createdAt),
      ];
      for (const text of cells) {
        const td = document.createElement("td");
        td.textContent = text; // אף פעם לא innerHTML
        tr.append(td);
      }
      if (tr.classList.contains("latest")) tr.cells[1].append(Object.assign(document.createElement("span"), { className: "tag", textContent: "עכשיו" }));
      else if (tr.classList.contains("mine")) tr.cells[1].append(Object.assign(document.createElement("span"), { className: "tag", textContent: "אני" }));
      body.append(tr);
    });
    status.textContent = "";
    table.hidden = false;
  } catch (err) {
    console.error(err);
    status.textContent = err.message === "not-configured"
      ? "לוח המובילים אינו זמין (חסרות הגדרות Firebase)."
      : "לא הצלחנו לטעון את לוח המובילים. נסו שוב מאוחר יותר.";
  }
}

// ===== ניווט =====
const actions = {
  "go-welcome": () => showScreen("welcome"),
  "go-login": goLogin,
  "go-leaderboard": showLeaderboard,
  "play-again": () => (session.nickname ? startGame() : goLogin()),
};

document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action]");
  if (btn && actions[btn.dataset.action]) actions[btn.dataset.action]();
});
$("#login-form").addEventListener("submit", onLoginSubmit);
$("#roll-btn").addEventListener("click", roll);
$("#restart-btn").addEventListener("click", restartGame);
$("#save-retry").addEventListener("click", saveScore);

// ===== עבודה בלי אינטרנט =====
// שומר עותק של המשחק בטלפון, כדי שייפתח גם במצב טיסה
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch((err) => console.error(err));
}
// תוצאות שנשמרו בטלפון עולות ללוח המובילים כשיש שוב אינטרנט
window.addEventListener("online", flushPending);
flushPending();
