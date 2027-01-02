// Newer versions of the phone app, from its own GitHub repository. Updates.java downloads and checks them, and Android installs them.
// The website is always the newest, so none of this shows there.
const thisVersion = (() => { try { return JSON.parse(window.Phone?.version?.() || "null"); } catch { return null; } })();
const FOUND = "update-found", LATER = "update-later", LAST = "last-version";
const foundBefore = () => { try { return JSON.parse(localStorage.getItem(FOUND)); } catch { return null; } };  // so the offer is there as soon as the app opens
const updates = {found: foundBefore(), step: "", part: 0, problem: "", at: 0};  // step: "", checking, getting, ready, installing or asked

const newer = () => thisVersion && updates.found?.code > thisVersion.code ? updates.found : null;

const UPDATE_PROBLEMS = {
  offline: "Couldn't reach GitHub. Check your connection and try again.", missing: "There's no version on GitHub to compare with yet.",
  late: "The new version is still reaching GitHub. Try again in a few minutes.", wrong: "The file on GitHub isn't an update for this app, so nothing was installed.",
  space: "Your phone is out of space. Free some, then try again.", blocked: "Your phone didn't allow the update. Let easyTrack install apps in its settings, then try again.",
  failed: "The update didn't work. Nothing has changed on your phone."};

function checkUpdates(asked) {
  if (!thisVersion || updates.step || !asked && Date.now() - updates.at < 3600000) return;
  updates.at = Date.now();
  if (asked) Object.assign(updates, {step: "checking", problem: ""});
  phone.checkUpdate();
}

function getUpdate() {
  if (!newer() || ["getting", "installing"].includes(updates.step)) return;
  if (updates.step === "ready" || updates.step === "asked") return installUpdate();
  Object.assign(updates, {step: "getting", part: 0, problem: ""});
  phone.getUpdate();
}

// Android closes the app to replace it, so what's being typed is kept first
function installUpdate() {
  Object.assign(updates, {step: "installing", problem: ""});
  keepDraft(); backUp();
  phone.installUpdate();
}

// The answers from Updates.java
function fromUpdates({found, part, got, asked, problem}) {
  const fresh = found && found.code !== updates.found?.code;
  if (found) { Object.assign(updates, {found, step: updates.step === "checking" ? "" : updates.step, problem: ""}); localStorage.setItem(FOUND, JSON.stringify(found)); }
  if (part !== undefined) updates.part = part;
  if (got) {
    updates.step = "ready";
    // Only while the person is looking at it: installing closes the app
    if (state.page === "update" && !state.draft && !document.hidden) installUpdate(); else notice("The update is ready. Open Settings, then Version, to install it.");
  }
  if (asked) updates.step = "asked";
  if (problem) { const was = updates.step; updates.step = ["installing", "asked"].includes(was) && ["stopped", "blocked", "space"].includes(problem) ? "ready" : ""; updates.problem = problem === "stopped" ? "" : problem; }
  if (state.draft || state.listening || sheetBox.open || document.activeElement?.tagName === "INPUT" || document.activeElement?.tagName === "TEXTAREA") return;
  if (state.page === "update" || state.page === "settings" || state.page === "ai" && fresh) draw();
}

// On the Add page, until it's installed or put off. Settings keeps showing it.
function updateLine() {
  const to = newer();
  return !to || localStorage.getItem(LATER) === String(to.code) ? "" : `<section class="newer"><b>easyTrack ${esc(to.name)} is ready</b><span><button class="link" data-do="later-update">Later</button><button class="main" data-do="update">Update</button></span></section>`;
}

const versionLine = () => !thisVersion ? "" : `<section class="panel setting"><h2><button class="line" data-do="page" data-value="update"><span>Version</span><small>${newer() ? `${esc(newer().name)} is ready` : esc(thisVersion.name)}</small>${icon("right")}</button></h2></section>`;

function updatePage() {
  const to = newer(), {step, part, problem, found} = updates, news = to || (found?.code === thisVersion?.code ? found : null), percent = Math.round(part * 100);
  const size = to?.size ? `, ${fmt(to.size / 1e6, 1)} MB` : "";
  return `<section class="panel updating">${backBar("Version")}
    <div class="totals"><b class="big">${esc((to || thisVersion).name)}</b><p>${to ? `You have ${esc(thisVersion.name)}${size}` : step === "checking" ? "Checking for a newer one…" : found ? "You have the newest version" : "This is the version on your phone"}</p></div>
    ${news?.news?.length ? `<div><h2>What's new</h2><ul>${news.news.map(n => `<li>${esc(n)}</li>`).join("")}</ul></div>` : ""}
    ${problem ? `<div class="trouble ${problem === "blocked" ? "blocked" : "offline"}" role="alert"><b>${icon(problem === "offline" ? "offline" : "unclear")}</b><p>${esc(UPDATE_PROBLEMS[problem] || UPDATE_PROBLEMS.failed)}${problem === "blocked" ? ` <button class="link" data-do="mic-settings">Open settings</button>` : ""}</p></div>` : ""}
    ${step === "getting" ? `<div class="saved" role="progressbar" aria-label="Downloading" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}">${pile(part)}<div><b class="big">${percent}%</b><p>Downloading</p></div></div>` :
      step === "installing" ? `<p role="status">Installing. easyTrack closes while Android replaces it. Open it again after a few seconds.</p>` :
      to ? `<button class="main wide" data-do="update">${step === "ready" || step === "asked" ? "Install" : problem ? "Try again" : "Update"}</button>
        <p class="note">${step === "asked" ? "Android asks you to confirm it. " : thisVersion.allowed ? "" : "The first time, Android asks you to let easyTrack install apps. Turn that on, then go back. "}Your log stays on your phone.</p>` :
      `<button class="wide" data-do="check-update" ${step === "checking" ? "disabled" : ""}>Check for a newer version</button>`}</section>`;
}

const UPDATE_ACTIONS = {
  update: () => { if (state.page !== "update") ACTIONS.page("update"); getUpdate(); },
  "check-update": () => checkUpdates(true),
  "later-update": () => { localStorage.setItem(LATER, newer().code); notice("You can still update from Settings."); },
};

// Says so once, the first time a newer version opens
function sayUpdated() {
  if (!thisVersion) return;
  const last = +localStorage.getItem(LAST);
  localStorage.setItem(LAST, thisVersion.code);
  if (last && last < thisVersion.code) notice(`easyTrack is now ${thisVersion.name}`, null, true);
}
