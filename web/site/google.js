// Signing in with Google from a page that has no server. Google's own page asks the person, then opens this one again with
// a key to easyTrack's folder in their Drive. The key lasts an hour. After that, Google gives a new one without asking.
const GOOGLE_PAGE = "https://accounts.google.com/o/oauth2/v2/auth", FOLDER = "https://www.googleapis.com/auth/drive.appdata";
const HERE = location.origin + location.pathname.replace(/index\.html$/, "");

// quiet: only a new key for someone who has signed in before, without showing them anything
function goToGoogle(quiet) {
  const state = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, "0")).join("");
  if (typeof keepDraft === "function") keepDraft();
  sessionStorage.setItem("easytrack-asking", JSON.stringify({state, quiet: Boolean(quiet), page: quiet ? window.pageNow?.() : null}));
  location.assign(`${GOOGLE_PAGE}?${new URLSearchParams({client_id: window.WEB.google, redirect_uri: HERE, response_type: "token", scope: FOLDER, state,
    ...(quiet ? {prompt: "none"} : {prompt: "select_account"}), ...(quiet && cloud.last?.email ? {login_hint: cloud.last.email} : {})})}`);
}

// The key that's kept, or null. stale: one that Google has stopped taking, or "all" to forget it
function webKey(stale) {
  try {
    const key = JSON.parse(localStorage.getItem("easytrack-google"));
    if (key && stale !== "all" && key.token !== stale && key.until > Date.now() + 60000) return key;
  } catch { /* there's none */ }
  if (stale) localStorage.removeItem("easytrack-google");
  return null;
}
function keepWebKey(key) { try { localStorage.setItem("easytrack-google", JSON.stringify(key)); } catch (error) { console.log("key not kept:", error); } }

// What Google came back with, if the person was just there: {came: "done", "out" or a key of SIGN_IN_TROUBLE, quiet, page}
window.fromGoogle = (() => {
  const given = new URLSearchParams(location.hash.slice(1));
  if (!given.has("access_token") && !given.has("error")) return null;
  history.replaceState(null, "", HERE);  // the key doesn't stay in the address
  let asked = null;
  try { asked = JSON.parse(sessionStorage.getItem("easytrack-asking")); } catch { /* not asked */ }
  sessionStorage.removeItem("easytrack-asking");
  if (!asked || asked.state !== given.get("state")) return null;  // this page didn't ask for it
  const token = given.get("access_token");
  if (token && !(given.get("scope") || "").split(" ").includes(FOLDER)) return {...asked, came: "drive"};
  if (token) keepWebKey({token, until: Date.now() + (+given.get("expires_in") || 3600) * 1000});
  return {...asked, came: token ? "done" : asked.quiet ? "out" : "stopped"};
})();

// Opening easyTrack, or coming back to it, after the hour is over: gets a new key straight away, unless something is being done
let renewing = false;
async function renewKey() {
  if (renewing || !signedIn() || cloud.last.out || webKey() || document.hidden || navigator.onLine === false || talk.on || !atRest()) return;
  renewing = true;
  try {
    await fetch("https://www.googleapis.com/generate_204", {mode: "no-cors", cache: "no-store", signal: AbortSignal.timeout(5000)});  // so that a bad connection doesn't leave an error page here
    if (!document.hidden && !talk.on && atRest() && !webKey()) return goToGoogle(true);
  } catch { /* offline: the next time */ } finally { renewing = false; }
}
