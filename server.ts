import express from "express";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { randomInt } from "node:crypto";
import { Server, type Socket } from "socket.io";
import { Room } from "./shared/engine";
import {
  join,
  action,
  type ClientEvents,
  type ServerEvents,
} from "./shared/contracts";

const app = express(),
  http = createServer(app),
  port = Number(process.env.PORT || 5173);
const io = new Server<ClientEvents, ServerEvents>(http, {
  maxHttpBufferSize: 5_000_000,
});
const address = Object.values(networkInterfaces())
  .flat()
  .find((i) => i?.family === "IPv4" && !i.internal)?.address;
const origin =
  process.env.PUBLIC_URL || (address ? "http://" + address + ":" + port : "");
class Session {
  room = new Room();
  clients = new Map<Socket<ClientEvents, ServerEvents>, string>();
  tokens = new Map<string, string>();
  last = Date.now();
  sync() {
    this.last = Date.now();
    for (const [token, id] of this.tokens)
      if (id !== "host" && !this.room.players.some((p) => p.id === id))
        this.tokens.delete(token);
    for (const [s, id] of this.clients) {
      if (
        id !== "host" &&
        id !== "tv" &&
        !this.room.players.some((p) => p.id === id)
      ) {
        this.clients.delete(s);
        s.emit("problem", "You were removed from this room.", true);
      } else s.emit("state", this.room.view(id));
    }
  }
}
const rooms = new Map<string, Session>();
function code() {
  let value = "";
  do {
    value = Array.from(
      { length: 5 },
      () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(32)],
    ).join("");
  } while (rooms.has(value));
  return value;
}
io.on("connection", (socket) => {
  let session: Session | undefined;
  let windowStart = 0,
    n = 0;
  function allowed() {
    if (Date.now() - windowStart >= 1000) {
      windowStart = Date.now();
      n = 0;
    }
    return ++n <= 40;
  }
  socket.on("join", (input) => {
    if (session || !allowed()) return;
    try {
      const j = join.parse(input),
        create = !j.code && j.role === "host",
        key = create ? code() : j.code;
      const s = create ? new Session() : rooms.get(key);
      if (!s) throw Error("Room not found. Check your code.");
      let id = j.token ? s.tokens.get(j.token) : undefined;
      if (create) {
        rooms.set(key, s);
        id = "host";
      } else if (j.role === "tv") id = "tv";
      else if (j.role === "player" && !j.token && j.name && j.avatar)
        id = s.room.add(j.name, j.avatar).id;
      else if (!id || (j.role === "host") !== (id === "host"))
        throw Error("Session expired. Join again.");
      const player = s.room.players.find((p) => p.id === id);
      if (player) player.online = true;
      const token = create || !j.token ? crypto.randomUUID() : j.token;
      if (id !== "tv") s.tokens.set(token, id);
      session = s;
      s.clients.set(socket, id);
      socket.emit("welcome", key, token, origin);
      s.sync();
    } catch (e) {
      socket.emit(
        "problem",
        e instanceof Error && e.name === "Error"
          ? e.message
          : "Check your room code and nickname.",
        true,
      );
    }
  });
  socket.on("act", (input, turn) => {
    const id = session?.clients.get(socket);
    if (!session || !id || !allowed() || !Number.isSafeInteger(turn)) return;
    const parsed = action.safeParse(input);
    if (!parsed.success)
      return socket.emit(
        "problem",
        "Check settings, prize limits, schedule and required fields.",
      );
    try {
      session.room.act(id, parsed.data, turn);
      session.sync();
    } catch (e) {
      socket.emit("problem", (e as Error).message);
    }
  });
  socket.on("disconnect", () => {
    if (!session) return;
    const id = session.clients.get(socket);
    session.clients.delete(socket);
    const p = session.room.players.find((p) => p.id === id);
    if (p && ![...session.clients.values()].includes(id!)) p.online = false;
    session.sync();
  });
});
setInterval(() => {
  for (const [key, s] of rooms) {
    if (!s.clients.size && Date.now() - s.last > 12 * 3600000)
      rooms.delete(key);
    else if (s.room.tick()) s.sync();
  }
}, 80);
if (process.argv.includes("--production")) {
  app.use(express.static("dist"));
  app.get("/photobooth", (_, res) =>
    res.sendFile("index.html", { root: "dist" }),
  );
} else {
  const { createServer: createVite } = await import("vite");
  const vite = await createVite({
    server: { middlewareMode: true, hmr: { server: http, path: "/vite-hmr" } },
  });
  app.use(vite.middlewares);
}
http.listen(port, "0.0.0.0", () =>
  console.log("Party ready on http://localhost:" + port + " • " + origin),
);
