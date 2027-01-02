# easyTrack for Android

A personal food and expense tracker. It is separate from the hackathon app and uses nothing from Sarvam.

- **Voice:** the phone's own voice typing (English, India). No key needed.
- **Reading a sentence:** rules on the phone read it first (`readSimply` in `app/read.js`), and keep it only if every word and number had a place: known foods with amounts and prices, known packets, usual purchases and days. Anything else goes to Gemini, such as a change of mind, an odd price, Hindi, a misspelt name or an unknown food. "Not right? Ask Gemini" sends the others. It's Gemini (`gemini-3.5-flash-lite` first) with your own free key, added in the app's Settings. Google limits each model on its own, so when one is used up the next in `MODELS` (`app/read.js`) carries on, and Settings shows it. When all are used up, the app says when they're back and doesn't ask until then. Without a key or internet, the rules on the phone read everything.
- **Calories:** worked out on the phone from the hackathon app's food list, never by the AI.
- **Your entries:** on the phone, and in your own Google Drive if you sign in. Settings has automatic backup to a file you choose (such as in Google Drive), restore and CSV.
- **Scanning:** barcodes are read on the phone and looked up in Open Food Facts. Photos of bills and labels go to Gemini, so they need the key.
- **Statements:** PNB and Google Pay PDFs are read on the phone and sent nowhere. A password is used once and not saved. Payments already in the log are skipped. Google Pay's layout was checked against a real statement, PNB's only against made-up ones.
- **Labels:** one free name for an expense, such as a trip, chosen on the check screen. The same labels name the people and shops on a Google Pay statement. All of it is in `app/labels.js`.
- **Shortcuts:** the Add screen offers what's logged often until there are shortcuts, and then it offers those. "Edit" there removes things, and makes, changes and orders shortcuts. A shortcut keeps its category, eatery, label, meal, way to pay and foods, and without a price it asks for it each time. Saying its name logs it, and holding the app's icon shows the first three.
- **Questions:** "how much did I spend at DCC this month?" is read by rules on the phone and answered from the log. They know months by name, months next to each other ("calories by month"), labels and categories, also without a question word ("december expenses"). A bar in an answer, in History or in Budgets opens the entries behind it (`listPage` in `app/app.js`). Gemini only reads the questions the rules can't, and ones in Hindi and other languages. What goes to Gemini then is the question with the names of your spots and categories, and for those languages the answer to put into words. The entries are never sent.
- **Health Connect:** on Android 14 and later, if the person turns it on in Settings. Sends food, water and weight, and reads steps, calories burned, workouts and weight.
- **Updates:** each time it opens, the app looks at `android-app/version.json` in the GitHub repository. If that's newer, it offers to download `easyTrack.apk` from there, checks it against the description, and hands it to Android, which only takes a file signed with the same key. So a push of this folder is what sends out a version. Nothing about the person is sent.
- **Days:** a day ends at 4 AM, in the app and on the widgets.
- **Widgets:** the app hands its daily totals to the Money and Calories widgets each time something changes.

| Folder | What's in it |
|---|---|
| `app/` | The screens. `read.js` reads sentences, `food.js` finds foods, `store.js` saves, `sync.js` keeps the log the same on every device through Google Drive, `more.js` has the newer features (own foods, balance, lent and split, scanning, weight, water, setup), `campus.js` adds campus foods and portions, `packets.js` adds packaged snacks, ice creams, dairy and protein powders with their pack sizes and prices, `sheet.js` opens lists, days and times in the app's own sheet, `statement.js` reads statements and keeps the labels for who was paid, `places.js` has the menus of the mess counter, DCC, Domino's and Amul (add a place there), `life.js` has the mess menu, eateries and safe to spend, `ask.js` answers questions about the log and suggests meals, `savings.js` has the savings goals, `foodlog.js` has the page of each meal, food by month, fibre and sugar, `health.js` decides what Health Connect gets and shows what it gives, `update.js` offers newer versions, `app.js` draws. `pdf.js` and `pdf.worker.js` are PDF.js 6.5.438 (Apache 2.0). `zxing.js` is ZXing 0.21.3 (Apache 2.0), which reads barcodes |
| `android/` | The Android side: voice, files, the back button, the lock, signing in with Google, automatic backup (`Backups.java`), updating itself (`Updates.java`), Health Connect (`Health.java`, compiled against the stand-ins in `stubs/`) and the two home screen widgets (`Widget.java`) |
| `tools/make_foods.py` | Makes `app/foods.js` from the hackathon folder. Run `tools/make_fibre.py` after it, which fills in fibre and sugar from INDB, USDA and IFCT |
| `tools/packets.txt` | The packaged snacks, ice creams, dairy and protein powders: calories, macros, pack sizes, prices and where each came from. Change it, then run `tools/make_packets.py` to make `app/packets.js` |
| `signing/` | The key that signs updates. **Keep it, and never publish it** |

To make a new version, raise `versionCode` and `versionName` in `android/AndroidManifest.xml`, write what's new in `news.txt`, and run `build.sh`. It also writes `version.json`. Push both files together with the app, and phones offer the update a few minutes later. Installing it over the old one keeps your entries.

## Where the log is kept

Since version 2.2, in a SQLite database on the Android side (`Log.java`), with one row for each entry. Each save writes only what changed, completely or not at all. The first start after an older version moves the old log over, checks that all of it arrived, and keeps the old text in the page's storage as `easytrack-before-2.2`. If the database can't be read, the app says so and offers a backup; the damaged file is renamed, never deleted. In a desktop browser the log stays in the page's own storage. The Gemini key is in a file that Android leaves out of the phone's backup.

The look, since 2.5: black, with yellow for food, blue for money and lavender for SU. Green is only for speaking and saving. Meals are bowls on a plate, and money is a stack of notes. The font is Anek Latin (SIL Open Font License, in `app/anek-licence.txt`), kept in the app so it works offline. Colours, sizes and spacing are the variables at the top of `app/style.css`.

The web app in `../web` shows these same screens.

## Google sign-in

`MainActivity.java` asks Android's own account manager for a key to easyTrack's hidden folder in the person's Drive, so there's no server and no secret. It works once Google Cloud has an Android client with this app's package name and signing key. The steps are in `../web/README.md`. The phone remembers which account was chosen in the same file as the Gemini key, which Android leaves out of the phone's backup.
