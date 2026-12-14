# 🎲 יאצי: משחק קוביות לווב

משחק יאצי (Yahtzee) לשחקן יחיד, כולו בעברית, עם לוח מובילים משותף. הוא נבנה כמטלה בקורס.

**🔗 לשחק:** https://yahtzee-game-c1b6a.web.app (הקישור יעבוד אחרי הפרסום הראשון)

## איך משחקים
- 13 תורות. בכל תור מטילים 5 קוביות, עד 3 פעמים.
- בין ההטלות לוחצים על קובייה כדי **להחזיק** אותה, כך שהיא לא תוטל שוב.
- אחרי הטלה אחת לפחות בוחרים משבצת פנויה בטבלה. הטבלה מראה מראש כמה נקודות כל משבצת תיתן. מותר לרשום 0.
- 63 נקודות ומעלה בחלק העליון מזכות בבונוס של 35. הניקוד המקסימלי הוא 375.

| משבצת | ניקוד |
|---|---|
| אחדות עד שישיות | סכום הקוביות מאותו מספר |
| שלישייה / רביעייה | סכום כל הקוביות |
| פול האוס (3+2) | 25 |
| רצף קטן (4 עוקבים) | 30 |
| רצף גדול (5 עוקבים) | 40 |
| יאצי (5 זהות) | 50 |
| צ'אנס | סכום כל הקוביות |

אין בונוס יאצי נוסף ואין חוקי ג'וקר.

## טכנולוגיות
- HTML, CSS ו-JavaScript פשוטים (ES modules), בלי build ובלי npm בצד הלקוח.
- Firebase Anonymous Authentication: רק כינוי, בלי שום מידע אישי.
- Cloud Firestore ללוח המובילים, מוגן ב-[`firestore.rules`](firestore.rules).
- Firebase Hosting, עם פרסום אוטומטי דרך GitHub Actions.
- בדיקות לניקוד עם `node:test`, המובנה ב-Node.

## מבנה
```
public/          האתר עצמו (index.html, style.css, app.js, scoring.js, firebase-config.js)
tests/           בדיקות הניקוד
firestore.rules  כללי האבטחה
firebase.json    הגדרות Hosting ו-Firestore
PRD.md           מסמך הדרישות
```

## פיתוח
```bash
node --test                                          # בדיקות
python3 -m http.server 8000 --directory public       # הרצה מקומית: http://localhost:8000
```

## פרסום
כל push ל-`main` מריץ את הבדיקות, ואם הן עוברות, מפרסם את האתר ואת `firestore.rules` ([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)). ב-Pull Requests רצות רק הבדיקות.

### הגדרה חד-פעמית
1. **הרשאות לחשבון השירות:** ב-Firebase Console ← ⚙️ Project settings ← Service accounts ← לחיצה על "Manage service account permissions". הלחיצה פותחת את Google Cloud. שם, ב-IAM, ליד החשבון `firebase-adminsdk-…`, לוחצים על ✏️ ומוסיפים את התפקידים **Firebase Admin** ו-**Service Usage Consumer**.
2. **מפתח:** חוזרים ל-Firebase Console ← Service accounts ← **Generate new private key**. יורד קובץ JSON. זה סוד: לא שולחים אותו לאף אחד ולא מעלים אותו למאגר.
3. **סוד ב-GitHub:** במאגר ← Settings ← Secrets and variables ← Actions ← **New repository secret**. השם הוא `FIREBASE_SERVICE_ACCOUNT`, והערך הוא כל התוכן של קובץ ה-JSON. אחר כך מוחקים את הקובץ מהמחשב.
4. ממזגים ל-`main`, או מריצים ידנית: Actions ← Test and deploy ← Run workflow. אפשר לעקוב בלשונית **Actions**.
