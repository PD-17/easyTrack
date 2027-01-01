# easyTrack for Android

A personal food and expense tracker. It is separate from the hackathon app and uses nothing from Sarvam.

- **Voice:** the phone's own voice typing (English, India). No key needed.
- **Reading a sentence:** Gemini (`gemini-3.5-flash-lite`, then `gemini-3.1-flash-lite`) with your own free key, added in the app's Settings. Without a key or internet, simple rules on the phone read it.
- **Calories:** worked out on the phone from the hackathon app's food list, never by the AI.
- **Your entries:** only on the phone. Settings has automatic backup to a file you choose (such as in Google Drive), restore and CSV.
- **Scanning:** barcodes are read on the phone and looked up in Open Food Facts. Photos of bills and labels go to Gemini, so they need the key.
- **Statements:** PNB and Google Pay PDFs are read on the phone and sent nowhere. A password is used once and not saved. Payments already in the log are skipped. Only made-up PDFs have been tried so far, because no real one was at hand.
- **Days:** a day ends at 4 AM, in the app and on the widgets.
- **Widgets:** the app hands its daily totals to the Money and Calories widgets each time something changes.

| Folder | What's in it |
|---|---|
| `app/` | The screens. `read.js` reads sentences, `food.js` finds foods, `store.js` saves, `more.js` has the newer features (own foods, balance, lent and split, scanning, weight, water, setup), `campus.js` adds campus foods and portions, `life.js` has the mess menu, campus spots and safe to spend, `statement.js` reads statements, `app.js` draws. `pdf.js` and `pdf.worker.js` are PDF.js 6.5.438 (Apache 2.0). `zxing.js` is ZXing 0.21.3 (Apache 2.0), which reads barcodes |
| `android/` | The Android side: voice, files, the back button the lock, automatic backup (`Backups.java`) and the two home screen widgets (`Widget.java`) |
| `tests/widgets/` | Tests of the Android side, run with Robolectric |
| `tools/make_foods.py` | Makes `app/foods.js` from the hackathon folder |
| `signing/` | The key that signs updates. **Keep it, and never publish it** |

To make a new version, raise `versionCode` in `android/AndroidManifest.xml` and run `build.sh`. Installing it over the old one keeps your entries.

## Where the log is kept

Since version 2.2, in a SQLite database on the Android side (`Log.java`), with one row for each entry. Each save writes only what changed, completely or not at all. The first start after an older version moves the old log over, checks that all of it arrived, and keeps the old text in the page's storage as `easytrack-before-2.2`. If the database can't be read, the app says so and offers a backup; the damaged file is renamed, never deleted. In a desktop browser the log stays in the page's own storage. The Gemini key is in a file that Android leaves out of the phone's backup.

The look: black and white, with green only for speaking and saving. Colours, sizes and spacing are the variables at the top of `app/style.css`.
