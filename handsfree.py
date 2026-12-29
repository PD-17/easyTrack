"""Hands-free voice: plays a reply, listens, and sends what was said once the user pauses."""
import base64

import streamlit as st

HTML = """<div class="hands-free"><button type="button" aria-label="Listen again"><i></i></button>
<p class="what" role="status"></p><p class="hint"></p></div>"""

# A new "turn" means: play this reply, then listen. The same turn again changes nothing.
JS = """
const running = new WeakMap();
const PAUSE = 1300, LONGEST = 25000, GIVE_UP = 60000;  // milliseconds

function toWav(chunks, rate) {
    const samples = chunks.reduce((n, c) => n + c.length, 0);
    const view = new DataView(new ArrayBuffer(44 + samples * 2));
    const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
    text(0, "RIFF"); view.setUint32(4, 36 + samples * 2, true); text(8, "WAVEfmt ");
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true);
    view.setUint16(34, 16, true); text(36, "data"); view.setUint32(40, samples * 2, true);
    let at = 44;
    for (const c of chunks) for (const s of c) { view.setInt16(at, Math.max(-1, Math.min(1, s)) * 32767, true); at += 2; }
    return new Uint8Array(view.buffer);
}

function toBase64(bytes) {
    let s = "";
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(s);
}

class Session {
    constructor(parent) {
        this.box = parent.querySelector(".hands-free");
        this.dot = parent.querySelector("i");
        parent.querySelector("button").onclick = () => { if (this.mode === "paused") this.listen(); };
    }
    show(mode, what, hint = "") {
        this.mode = mode;
        this.box.dataset.mode = mode;
        this.box.querySelector(".what").textContent = what;
        this.box.querySelector(".hint").textContent = hint;
        this.dot.style.transform = "";
    }
    async start(audio) {
        this.stopListening();
        if (audio) {
            this.show("speaking", "Speaking");
            this.player = new Audio("data:audio/mp3;base64," + audio);
            await new Promise((done) => {
                this.player.onended = this.player.onerror = this.player.onpause = done;
                this.player.play().catch(done);
            });
        }
        if (!this.closed) this.listen();
    }
    async listen() {
        this.stopListening();
        const mine = (this.round = {});
        try {
            const stream = await navigator.mediaDevices.getUserMedia(
                { audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
            if (this.closed || this.round !== mine) return stream.getTracks().forEach((t) => t.stop());
            this.stream = stream;
            this.sound = new AudioContext();
            await this.sound.resume();
        } catch (error) {
            this.show("paused", "I can't hear you", "Allow the microphone for this page, then tap the circle.");
            return;
        }
        const step = Math.max(1, Math.floor(this.sound.sampleRate / 16000)), rate = this.sound.sampleRate / step;
        const source = this.sound.createMediaStreamSource(this.stream);
        const reader = this.sound.createScriptProcessor(4096, 1, 1);
        let kept = [], noise = 0.01, loud = 0, spokeAt = 0, quietSince = 0, started = performance.now();
        reader.onaudioprocess = ({ inputBuffer }) => {
            const all = inputBuffer.getChannelData(0), now = performance.now();
            const part = new Float32Array(Math.floor(all.length / step));
            for (let i = 0; i < part.length; i++) {  // average, so speech stays clean at the lower rate
                let sum = 0;
                for (let j = 0; j < step; j++) sum += all[i * step + j];
                part[i] = sum / step;
            }
            const level = Math.sqrt(part.reduce((s, x) => s + x * x, 0) / part.length);
            const speaking = level > Math.max(0.012, noise * 3);
            this.dot.style.transform = `scale(${1 + Math.min(level * 6, 0.6)})`;
            kept.push(part);
            if (!spokeAt) {
                if (!speaking) noise = noise * 0.9 + Math.min(level, 0.05) * 0.1;
                loud = speaking ? loud + 1 : 0;
                if (loud >= 2) { spokeAt = quietSince = now; }
                else if (kept.length > 8) kept.shift();  // keep a moment from before the first word
                if (!spokeAt && now - started > GIVE_UP) {
                    this.stopListening();
                    this.show("paused", "Paused", "Tap the circle to go on.");
                }
                return;
            }
            if (speaking) quietSince = now;
            if (now - quietSince > PAUSE || now - spokeAt > LONGEST) {
                this.stopListening();
                this.show("thinking", "Thinking");
                this.send(toBase64(toWav(kept, rate)));
            }
        };
        source.connect(reader);
        reader.connect(this.sound.destination);
        this.reader = reader;
        this.show("listening", "Listening", "Stop talking when you're done.");
    }
    stopListening() {
        this.round = null;
        if (this.reader) this.reader.onaudioprocess = null;
        this.stream?.getTracks().forEach((t) => t.stop());
        this.sound?.close();
        this.reader = this.stream = this.sound = null;
    }
    close() {
        this.closed = true;
        this.player?.pause();
        this.stopListening();
    }
}

export default function({ data, setTriggerValue, parentElement }) {
    let session = running.get(parentElement);
    if (!session) running.set(parentElement, session = new Session(parentElement));
    session.send = (clip) => setTriggerValue("clip", clip);
    if (session.turn !== data.turn) {
        session.turn = data.turn;
        session.start(data.audio);
    }
    return () => { session.close(); running.delete(parentElement); };
}
"""
_component = st.components.v2.component("hands_free", html=HTML, js=JS, isolate_styles=False)


def listen(turn, audio, on_clip):
    """Play the audio (MP3 bytes or None), then listen. on_clip gets WAV bytes."""
    def send():
        clip = st.session_state["hands-free"].clip
        if clip:
            on_clip(base64.b64decode(clip))

    _component(key="hands-free", on_clip_change=send,
               data={"turn": turn, "audio": base64.b64encode(audio).decode() if audio else None})
