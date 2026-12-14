import { firebaseConfig } from "./firebase-config.js";

// ===== קבועים =====
const FIREBASE_VERSION = "13.5.0";
const FIREBASE_CDN = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;
const NICK_KEY = "yahtzee.nickname";
const NICK_MIN = 2;
const NICK_MAX = 20;

// ===== עזרים =====
const $ = (sel) => document.querySelector(sel);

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
      return { auth: authMod.getAuth(app), db: fsMod.getFirestore(app), authMod, fsMod };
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
const session = { nickname: "", uid: null };

// ===== כניסה =====
function validateNickname(raw) {
  const nick = raw.trim();
  if (nick.length < NICK_MIN) return { ok: false, msg: `הכינוי צריך להכיל לפחות ${NICK_MIN} תווים.` };
  if (nick.length > NICK_MAX) return { ok: false, msg: `הכינוי יכול להכיל עד ${NICK_MAX} תווים.` };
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

  const btn = $("#login-submit");
  btn.disabled = true;
  btn.textContent = "מתחבר…";
  try {
    const user = await signIn();
    session.uid = user.uid;
    session.nickname = result.nick;
    saveNickname(result.nick);
    startGame();
  } catch (err) {
    console.error(err);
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

// ===== משחק (שלב הבא) =====
function startGame() {
  // ימומש בשלב 3
}

// ===== ניווט =====
const actions = {
  "go-welcome": () => showScreen("welcome"),
  "go-login": goLogin,
  "go-leaderboard": () => {}, // ימומש בשלב 4
};

document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action]");
  if (btn && actions[btn.dataset.action]) actions[btn.dataset.action]();
});
$("#login-form").addEventListener("submit", onLoginSubmit);
