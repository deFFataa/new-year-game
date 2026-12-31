import {
  modes,
  avatars,
  seconds,
  type Action,
  type Memory,
  type Deal,
  type Player,
  type Result,
} from "./contracts";
import { points, puzzle, shuffle, type QuestionHistory } from "./memory";
export function banker(values: number[], rate: number, cap: number) {
  return Math.min(
    cap,
    Math.max(
      0.01,
      Math.round((values.reduce((a, b) => a + b, 0) / values.length) * rate),
    ),
  );
}
function check(ok: unknown): asserts ok {
  if (!ok) throw Error("That action isn’t available now.");
}
type Phase =
  | "lobby"
  | "intro"
  | "countdown"
  | "study"
  | "answer"
  | "locked"
  | "reveal"
  | "scores"
  | "choose"
  | "open"
  | "show"
  | "calling"
  | "offer"
  | "final"
  | "finished";
// Public identifiers only. Reconnect tokens are generated separately on the server.
function publicId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
}
export class Room {
  players: Player[] = [];
  photoRound = 0;
  questionHistory: QuestionHistory = [];
  phase: Phase = "lobby";
  turn = 0;
  end = 0;
  pauseAt = 0;
  round = 0;
  q = 0;
  volume = 65;
  sound = true;
  memory?: Memory;
  deal?: Deal;
  p?: ReturnType<typeof puzzle>;
  answers = new Map<string, { value: string[]; earned: number }>();
  votes = new Map<string, boolean>();
  contestant = "";
  personal = -1;
  last = -1;
  values: number[] = [];
  opened: number[] = [];
  left = 0;
  offer = 0;
  paid: number | null = null;
  simulation = false;
  result?: Result;
  add(name: string, avatar: string, demo = false) {
    if (this.players.length >= 30) throw Error("Room is full");
    if (this.players.some((p) => p.name.toLowerCase() === name.toLowerCase()))
      throw Error("Nickname already in use");
    const p = { id: publicId(), name, avatar, score: 0, online: true, demo };
    this.players.push(p);
    return p;
  }
  go(phase: Phase, ms = 0) {
    this.phase = phase;
    this.end = ms ? Date.now() + ms : 0;
    this.turn++;
  }
  start(c: Memory | Deal) {
    const available = this.players.filter((p) => p.online);
    if (!available.length)
      throw Error("Join on a phone or add demo players first.");
    const candidate =
      "prizes" in c
        ? c.contestant
          ? available.find((p) => p.id === c.contestant)
          : shuffle(available)[0]
        : undefined;
    if ("prizes" in c && !candidate)
      throw Error("Select a connected contestant");
    this.photoRound = 0;
    this.questionHistory = [];
    this.round = this.q = this.pauseAt = this.offer = 0;
    this.answers.clear();
    this.votes.clear();
    this.result = undefined;
    this.memory = undefined;
    this.deal = undefined;
    this.p = undefined;
    this.simulation = false;
    this.paid = null;
    if ("prizes" in c) {
      this.deal = c;
      this.contestant = candidate!.id;
      this.values = shuffle(c.prizes);
      this.opened = [];
      this.personal = this.last = -1;
      this.left = c.schedule[0];
      this.go("choose");
    } else {
      this.memory = c;
      this.players.forEach((p) => (p.score = 0));
      this.prepare();
    }
  }
  prepare() {
    const c = this.memory!,
      mode = this.q
        ? this.p!.mode
        : c.random
          ? shuffle(c.modes)[0]
          : c.modes[this.round % c.modes.length];
    this.answers.clear();
    this.p = puzzle(
      c,
      this.round,
      this.q,
      mode,
      this.q ? this.p?.tiles : undefined,
      this.photoRound,
      this.questionHistory,
    );
    if (!this.q) this.go("intro", 2400);
    else if ([modes[0], modes[1], modes[5]].some((m) => m === mode))
      this.go("answer", c.answer * 1000);
    else this.go("countdown", 3000);
  }
  finish(value = 0) {
    if (!this.result) {
      const best = Math.max(0, ...this.players.map((p) => p.score));
      this.result = {
        game: this.memory ? "memory" : "case",
        id: publicId(),
        winner: this.players
          .filter((p) =>
            this.memory ? p.score === best : p.id === this.contestant,
          )
          .map((p) => p.name)
          .join(", "),
        value: this.memory ? best : value,
        currency: this.deal?.currency ?? "",
        cash: this.deal?.cash ?? false,
      };
    }
    this.go("finished");
  }
  advance() {
    const c = this.memory,
      d = this.deal;
    if (c && this.p) {
      switch (this.phase) {
        case "intro":
          return this.go("countdown", 3000);
        case "countdown":
          return this.go("study", (c.study || seconds[this.p.level]) * 1000);
        case "study":
          return this.go("answer", c.answer * 1000);
        case "answer":
          return this.go("locked", 900);
        case "locked":
          for (const player of this.players)
            player.score += this.answers.get(player.id)?.earned ?? 0;
          return this.go("reveal", 3500);
        case "reveal":
          if (
            ++this.q < c.questions &&
            (this.p.mode !== modes[5] ||
              this.q <
                c.photos[this.photoRound % c.photos.length].questions.length)
          )
            return this.prepare();
          return this.go("scores", c.auto ? 4500 : 0);
        case "scores":
          if (this.round + 1 >= c.rounds) return this.finish();
          if (this.p.mode === modes[5]) this.photoRound++;
          this.round++;
          this.q = 0;
          return this.prepare();
      }
    }
    if (d) {
      if (this.phase === "show") {
        if (this.opened.length === this.values.length - 2)
          return this.go("final");
        if (this.left) return this.go("open");
        const rates = d.rates;
        this.offer = banker(
          this.values.filter((_, i) => !this.opened.includes(i)),
          rates[
            Math.min(2, Math.floor((this.round * 3) / (d.schedule.length - 1)))
          ],
          d.cap,
        );
        this.votes.clear();
        return this.go("calling", d.manual && !this.simulation ? 0 : 2200);
      }
      if (this.phase === "calling") return this.go("offer");
    }
    check(false);
  }
  act(id: string, a: Action, turn = this.turn, now = Date.now()) {
    const host = id === "host",
      player = this.players.find((p) => p.id === id && p.online);
    check(host || player);
    if (a.type === "audio") {
      check(host);
      this.volume = a.volume;
      this.sound = a.sound;
      return;
    }
    check(turn === this.turn);
    const d = this.deal,
      c = this.memory;
    if (a.type === "end") {
      check(host);
      this.pauseAt = 0;
      this.memory = this.deal = this.p = this.result = undefined;
      this.values = [];
      this.answers.clear();
      this.votes.clear();
      return this.go("lobby");
    }
    if (a.type === "pause") {
      check(host && (c || d) && this.phase !== "finished");
      if (this.pauseAt) {
        if (this.end) this.end += now - this.pauseAt;
        this.pauseAt = 0;
      } else this.pauseAt = now;
      this.turn++;
      return;
    }
    if (a.type === "restart") {
      check(host && (c || d));
      return this.start((c || d)!);
    }
    check(!this.pauseAt && (!this.end || now < this.end));
    if (a.type === "memory" || a.type === "case") {
      check(host && this.phase === "lobby");
      return this.start(a.config);
    }
    if (a.type === "demo") {
      check(host && this.phase === "lobby");
      for (const [i, name] of ["Lola", "Kuya", "Ate", "Tito"].entries())
        if (
          this.players.length < 30 &&
          !this.players.some((p) => p.name.toLowerCase() === name.toLowerCase())
        )
          this.add(name, avatars[i], true);
      return;
    }
    if (a.type === "remove" || a.type === "score") {
      const p = this.players.find((p) => p.id === a.id);
      check(host && p && this.phase !== "finished");
      if (a.type === "score") {
        check(!d);
        p.score = a.points;
      } else {
        check(!d || a.id !== this.contestant);
        this.players = this.players.filter((x) => x !== p);
        this.answers.delete(p.id);
        this.votes.delete(p.id);
      }
      return;
    }
    if (a.type === "reset") {
      check(host && this.phase === "lobby");
      this.players.forEach((p) => (p.score = 0));
      return;
    }
    if (a.type === "next") {
      check(host);
      return this.advance();
    }
    if (a.type === "answer") {
      const puzzle = this.p;
      check(
        player &&
          this.phase === "answer" &&
          c &&
          puzzle &&
          !this.answers.has(id) &&
          a.value.length === puzzle.key.length,
      );
      const pos = puzzle.mode === modes[4];
      check(
        pos
          ? new Set(a.value).size === a.value.length &&
              a.value.every((x) => Object.keys(puzzle.tiles).includes(x))
          : a.value.every((x) => puzzle.options.includes(x)),
      );
      const value = pos ? [...a.value].sort() : a.value;
      const correct = value.every((x, i) => x === puzzle.key[i]);
      this.answers.set(id, {
        value,
        earned: correct
          ? points(
              puzzle.level,
              c.speed ? (this.end - now) / (1000 * c.answer) : 0,
              c.double && this.round === c.rounds - 1,
            )
          : 0,
      });
      return;
    }
    check(d);
    if (a.type === "vote") {
      check(
        this.phase === "offer" &&
          d.vote &&
          player &&
          id !== this.contestant &&
          !this.votes.has(id),
      );
      this.votes.set(id, a.yes);
      return;
    }
    check(host || id === this.contestant);
    if (a.type === "pick") {
      check(
        a.index < this.values.length &&
          a.index !== this.personal &&
          !this.opened.includes(a.index),
      );
      if (this.phase === "choose") {
        this.personal = a.index;
        return this.go("open");
      }
      check(this.phase === "open");
      this.opened.push(a.index);
      this.last = a.index;
      this.left--;
      return this.go("show", d.animate ? 1800 : 400);
    }
    if (a.type === "offer") {
      check(
        host && ["offer", "calling"].includes(this.phase) && a.amount <= d.cap,
      );
      this.offer = a.amount;
      this.votes.clear();
      return this.go("offer");
    }
    if (a.type === "simulate") {
      check(
        host &&
          this.phase === "finished" &&
          this.paid !== null &&
          d.whatIf &&
          !this.simulation,
      );
      this.simulation = true;
    } else if (a.type === "keep" || a.type === "swap") {
      check(this.phase === "final" && (a.type === "keep" || d.swap));
      if (a.type === "swap")
        this.personal = this.values.findIndex(
          (_, i) => i !== this.personal && !this.opened.includes(i),
        );
      return this.finish(this.values[this.personal]);
    } else {
      check(this.phase === "offer");
      if (a.type === "accept") {
        check(this.paid === null && a.amount === this.offer);
        this.paid = this.offer;
        return this.finish(this.offer);
      }
      check(a.type === "reject");
    }
    this.left = d.schedule[++this.round];
    this.go("open");
  }
  tick() {
    const now = Date.now();
    if (this.pauseAt) return false;
    if (this.end && now >= this.end) {
      this.advance();
      return true;
    }
    let changed = false;
    for (const p of this.players.filter((p) => p.demo)) {
      if (
        this.phase === "answer" &&
        !this.answers.has(p.id) &&
        this.end < now + this.memory!.answer * 700
      ) {
        const t = this.p!;
        const value =
          t.mode === modes[4]
            ? shuffle(Object.keys(t.tiles)).slice(0, t.key.length)
            : t.key.map(() => shuffle(t.options)[0]);
        this.act(p.id, { type: "answer", value }, this.turn, now);
        changed = true;
      }
      if (
        this.phase === "offer" &&
        this.deal?.vote &&
        p.id !== this.contestant &&
        !this.votes.has(p.id)
      ) {
        this.act(p.id, { type: "vote", yes: Math.random() < 0.5 });
        changed = true;
      }
    }
    return changed;
  }
  view(id: string) {
    const p = this.p,
      d = this.deal,
      phase = this.phase,
      study = phase === "study",
      reveal = phase === "reveal",
      mine = this.answers.get(id);
    return {
      phase,
      turn: this.turn,
      now: Date.now(),
      end: this.end,
      paused: this.pauseAt,
      round: this.round,
      players: this.players,
      me: id,
      volume: this.volume,
      sound: this.sound,
      result: this.result,
      memory:
        p && this.memory
          ? {
              mode: p.mode,
              level: p.level,
              rounds: this.memory.rounds,
              q: this.q,
              size: p.size,
              tiles: study
                ? p.tiles
                : reveal && p.mode === modes[4]
                  ? p.tiles
                  : phase === "answer"
                    ? p.remaining
                    : [],
              photo: study ? p.photo : "",
              prompt: ["answer", "locked", "reveal"].includes(phase)
                ? p.prompt
                : "",
              options: phase === "answer" ? p.options : [],
              count: phase === "answer" ? p.key.length : 0,
              key: reveal ? p.key : [],
              submitted: !!mine,
              total: this.answers.size,
              earned: reveal ? mine?.earned : undefined,
              awards: reveal
                ? this.players.map((p) => ({
                    id: p.id,
                    points: this.answers.get(p.id)?.earned ?? 0,
                  }))
                : [],
            }
          : undefined,
      deal: d
        ? {
            ...d,
            contestant: this.contestant,
            personal: this.personal,
            opened: this.opened.map((index) => ({
              index,
              value: this.values[index],
            })),
            left: this.left,
            offer:
              phase === "offer" || (phase === "calling" && id === "host")
                ? this.offer
                : 0,
            yes: [...this.votes.values()].filter(Boolean).length,
            votes: this.votes.size,
            voted: this.votes.has(id),
            simulation: this.simulation,
            paid: this.paid,
            final:
              phase === "finished" && (this.paid === null || this.simulation)
                ? this.values[this.personal]
                : undefined,
          }
        : undefined,
    };
  }
}
export type Snapshot = ReturnType<Room["view"]>;
