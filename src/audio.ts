import { useParty, load, save } from "./store";
let ctx: AudioContext | undefined;
const track = new Audio();
track.loop = true;
let muted = load("mute", false);
export const isMuted = () => muted;
export const playing = () => !track.paused;
export const hasTrack = () => !!track.src;
export function toggleMusic(file?: File) {
  if (file) {
    if (track.src) URL.revokeObjectURL(track.src);
    track.src = URL.createObjectURL(file);
  }
  if (track.paused || file) return track.play();
  track.pause();
}
function volume() {
  return muted ? 0 : (useParty.getState().s?.volume ?? 65) / 100;
}
export function mute() {
  muted = !muted;
  save("mute", muted);
  track.volume = volume() * 0.5;
}
export function cue(...notes: number[]) {
  if (!volume() || !ctx || !useParty.getState().s?.sound) return;
  const c = ctx;
  notes.forEach((f, i) => {
    const t = c.currentTime + 0.12 * i,
      o = c.createOscillator(),
      g = c.createGain();
    o.frequency.value = f;
    g.gain.setValueAtTime(0.12 * volume(), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + 0.3);
  });
}
document.addEventListener("click", (e) => {
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  if ((e.target as Element).closest("button")) cue(530);
});
useParty.subscribe(({ s }, { s: prev }) => {
  track.volume = volume() * 0.5;
  if (!s || s.phase === prev?.phase) return;
  switch (s.phase) {
    case "show":
      return cue(
        140,
        260,
        ...(s.deal!.opened.at(-1)!.value >
        [...s.deal!.prizes].sort((a, b) => a - b)[s.deal!.prizes.length / 2 - 1]
          ? [190, 110]
          : [680, 910]),
      );
    case "calling":
      return cue(700, 830, 700, 830);
    case "open":
      if (prev?.phase === "offer") cue(330, 180);
      break;
    case "reveal":
      return s.memory?.earned === 0 ? cue(200, 110) : cue(660, 880);
    case "scores":
      return cue(450, 675, 900);
    case "finished":
      return s.deal?.paid
        ? cue(940, 1180, 1410)
        : cue(390, 490, 585, 780, 980, 1170);
  }
});
