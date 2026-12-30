import { create } from "zustand";
import { io, type Socket } from "socket.io-client";
import { Room } from "../shared/engine";
import {
  action,
  type Join,
  type Action,
  type View,
  type ClientEvents,
  type ServerEvents,
  type Result,
} from "../shared/contracts";
const params = new URLSearchParams(location.search);
export const local = params.has("local"),
  role = params.has("join") ? "player" : params.has("tv") ? "tv" : "host",
  host = role === "host",
  tv = role === "tv";
export const initial = (
  params.get("join") ||
  params.get("tv") ||
  ""
).toUpperCase();
export function load<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}
export function save(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}
const sessionKey = role + initial;
let ticket = load<Join | undefined>(sessionKey, undefined);
type State = {
  s?: View;
  error: string;
  status: string;
  code: string;
  url: string;
  offset: number;
};
export const useParty = create<State>(() => ({
  error: "",
  status: host || initial || ticket ? "Connecting…" : "",
  code: "",
  url: "",
  offset: 0,
}));
const set = useParty.setState;
export const warn = (error: string) => set({ error });
function receive(s: View) {
  const first = !useParty.getState().s;

  set({ s, status: "", offset: s.now - Date.now() });
  if (host && first) {
    const audio = load("roomAudio", { volume: 65, sound: true });
    if (audio.volume !== s.volume || audio.sound !== s.sound)
      send({ type: "audio", ...audio });
  }
  if (host && s.result) {
    const log = load<Result[]>("results", []);
    if (!log.some((r) => r.id === s.result!.id))
      save("results", [s.result, ...log]);
  }
}
let room: Room | undefined,
  me = "";
const socket: Socket<ServerEvents, ClientEvents> = io({ autoConnect: false });
export function connect(j: Join) {
  ticket = j;
  set({ status: "Connecting…", error: "" });
  if (socket.connected) socket.emit("join", j);
  else socket.connect();
}
socket.on("connect", () => {
  if (ticket) socket.emit("join", ticket);
});
socket.on("connect_error", () =>
  set({ status: "Server unavailable. Retrying…" }),
);
socket.on("disconnect", () => set({ status: "Disconnected. Reconnecting…" }));
socket.on("welcome", (code, token, origin) => {
  ticket = { role, code, token };
  save(sessionKey, ticket);
  const base =
    origin &&
    (["localhost", "127.0.0.1", "0.0.0.0"].includes(location.hostname) ||
      origin.startsWith("https:"))
      ? origin
      : location.origin;
  set({ code, url: base + "/?join=" + code, error: "" });
});
socket.on("state", receive);
socket.on("problem", (error, failed) => {
  if (!failed) return warn(error);
  socket.disconnect();
  localStorage.removeItem(sessionKey);
  if (host && ticket?.token) {
    connect({ role, code: "" });
    return;
  }
  ticket = undefined;
  set({ s: undefined, status: "", error });
});
export function send(a: Action) {
  const s = useParty.getState().s;
  if (!s) return;
  if (a.type === "audio")
    save("roomAudio", { volume: a.volume, sound: a.sound });
  warn("");
  if (room) {
    try {
      const parsed = action.safeParse(a);
      if (!parsed.success)
        throw Error("Check the required fields, prize amounts and schedule.");
      room.act(
        a.type === "answer" || a.type === "vote" ? me : "host",
        parsed.data,
        s.turn,
      );
      receive(room.view(me));
    } catch (e) {
      warn((e as Error).message);
    }
  } else if (socket.connected) socket.emit("act", a, s.turn);
}
if (local && host) {
  room = new Room();
  me = room.add("You", "😎").id;
  receive(room.view(me));
  setInterval(() => {
    if (room?.tick()) receive(room.view(me));
  }, 80);
} else if (ticket) connect(ticket);
else if (host || (tv && initial)) connect({ role, code: initial });
else set({ status: "" });
export function fresh() {
  localStorage.removeItem(sessionKey);
  location.assign(host ? "/" : "/?join");
}
