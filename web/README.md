# easyTrack on the web

The Android app's screens in a browser. Gemini reads and hears entries, and Google sign-in keeps the same log on the phone and the web. It's a plain website with no server, so there's nothing to rent. It replaces the Streamlit version (`app.py` in the folder above), which still works.

| | |
|---|---|
| `site/` | What only the web has: microphone, questions, hands-free, signing in (`google.js`) and your client ID (`config.js`) |
| `../android-app/app/` | The screens, shared with the Android app. `read.js` asks Gemini, and `sync.js` keeps the log the same on every device. |
| `site/privacy.html` | The privacy policy, which Google asks for. Change it, and its date, whenever easyTrack starts using data in a new way. |
| `build.py` | Puts the two together in `_site/` |
| `../.github/workflows/website.yml` | Does that on GitHub after every push, and publishes it |

## Try it on your computer

```bash
python web/build.py --serve
```

Open http://localhost:8000 and paste your free Gemini key in Settings.

## Put it online

1. In the repository on GitHub, open **Settings**, then **Pages**, and set **Source** to **GitHub Actions**.
2. Push. If you pushed before step 1, open **Actions**, choose **Website** and run it again.
3. The website is at `https://pd-17.github.io/easyTrack/`.

## Turn on Google sign-in

Use a personal Gmail account, since a college account may not be allowed to do this.

No card is needed: signing in and the [Drive API](https://developers.google.com/workspace/guides/quota-pricing) are free without a billing account. Skip any offer of a free trial, which is what asks for a card. If step 1 won't go on without one, make the project in the [Firebase console](https://console.firebase.google.com/) instead, without Google Analytics. It's [also a Google Cloud project](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans), so choose it at the top of the page in the steps after that.

1. In [Google Cloud](https://console.cloud.google.com/projectcreate), make a project called easyTrack.
2. Turn on the [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com) for it.
3. Open [Google Auth Platform](https://console.cloud.google.com/auth/overview), choose **Get started**, and pick **External** as the audience.
4. Put the website online first (the steps above), so that the next two addresses open. Then, under **Branding**, fill in what Google needs before it lets you publish, and save:
   - App name: `easyTrack`
   - User support email and developer contact: your own. People see the support email when they sign in.
   - Application home page: `https://pd-17.github.io/easyTrack/`
   - Application privacy policy link: `https://pd-17.github.io/easyTrack/privacy.html`
   - Authorised domains: `pd-17.github.io`

   Leave the logo empty. Until Google has checked an app's branding, [it shows people the website's address instead of the name and logo](https://support.google.com/cloud/answer/15549049), and signing in works the same.
5. Under **Audience**, choose **Publish app**.
6. Under **Clients**, create one for the phone, of the type **Android**:
   - Package name: `app.easytrack.personal`
   - SHA-1: `05:7E:EE:2D:37:CE:A0:79:35:ED:77:12:53:C4:D0:CC:73:92:4A:24`
7. Create another for the website, of the type **Web application**. As authorised redirect URIs, add `https://pd-17.github.io/easyTrack/` and `http://localhost:8000/`, each with the slash at the end.
8. Put the website's **client ID** in `site/config.js`. It isn't a secret. The client secret isn't used, so leave it where it is.

Both clients must be in the same project, or the phone and the website won't see the same log.

## Where things are kept

`site/privacy.html` tells people this in full.

- **The log:** in the browser or on the phone, and, once signed in, in a hidden folder in your own Google Drive that only easyTrack can open. To delete that copy, open Drive's settings, then **Manage apps**, and remove easyTrack.
- **The Gemini key:** only in the browser or on the phone where you pasted it. On the free plan, Google may use what's sent to Gemini to improve its products.
- **Signing in:** the phone signs in once. Google gives a website access for an hour at a time, so the website gets a new hour by itself when you open it or come back to it.
