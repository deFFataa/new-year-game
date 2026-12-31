import test from "node:test";
import assert from "node:assert/strict";
import { Room, banker } from "../shared/engine";
import { points, puzzle, shuffle } from "../shared/memory";
import { action, defaults, brief, format, modes } from "../shared/contracts";

function setup() {
  const room = new Room(),
    a = room.add("A", "🐸"),
    b = room.add("B", "🐯");
  return { room, a, b };
}
test("both games can start with exactly two connected players and no demos", () => {
  for (const config of [defaults, brief]) {
    const { room, a } = setup();
    room.act("host", "prizes" in config
      ? { type: "case", config: { ...config, contestant: a.id } }
      : { type: "memory", config });
    assert.equal(room.players.length, 2);
    assert.ok(room.players.every((player) => player.online && !player.demo));
    assert.equal(room.phase, "prizes" in config ? "choose" : "intro");
  }
});
test("scoring tiers, capped speed bonus and double round", () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((i) => points(i, 0, false)),
    [100, 200, 300, 500, 1000],
  );
  assert.equal(points(1, 0.5, true), 450);
  assert.equal(points(4, 5, true), 2100);
  assert.equal(points(0, -1, false), 100);
});
test("all generated options are unique and exactly one matches the grid", () => {
  for (let level = 0; level < 5; level++)
    for (let q = 0; q < 60; q++) {
      const p = puzzle({ ...defaults, level }, 0, q, modes[0]);
      assert.equal(new Set(p.options).size, 4);
      assert.equal(p.options.filter((x) => x === p.key[0]).length, 1);
      assert.equal(new Set(p.tiles).size, [4, 8, 12, 16, 25][level]);
      const coordinate = p.prompt.match(/row (\d+), column (\d+)/);
      const row = p.prompt.match(/in row (\d+)\?/);
      const col = p.prompt.match(/in column (\d+)\?/);
      const neighbor = p.prompt.match(
        /immediately (left of|right of|above|below) (.+)\?/,
      );
      if (p.prompt === "Which object was not shown?")
        assert.deepEqual(
          p.options.filter((x) => !p.tiles.includes(x)),
          p.key,
        );
      else if (p.prompt === "Which object appeared in the grid?")
        assert.deepEqual(
          p.options.filter((x) => p.tiles.includes(x)),
          p.key,
        );
      else if (coordinate)
        assert.equal(
          p.key[0],
          p.tiles[
            (Number(coordinate[1]) - 1) * p.size + Number(coordinate[2]) - 1
          ],
        );
      else if (row || col) {
        const matching = p.tiles.filter((_, i) =>
          row
            ? Math.floor(i / p.size) === Number(row[1]) - 1
            : i % p.size === Number(col![1]) - 1,
        );
        assert.deepEqual(
          p.options.filter((x) => matching.includes(x)),
          p.key,
        );
      } else if (neighbor) {
        const anchor = p.tiles.indexOf(neighbor[2]);
        const offset = {
          "left of": -1,
          "right of": 1,
          above: -p.size,
          below: p.size,
        }[neighbor[1]]!;
        assert.ok(anchor >= 0);
        assert.equal(p.key[0], p.tiles[anchor + offset]);
        if (Math.abs(offset) === 1)
          assert.equal(
            Math.floor(anchor / p.size),
            Math.floor((anchor + offset) / p.size),
          );
      } else {
        const categories = {
          fruits: Array.from("🍎🍌🍇🍓🍉🍍🍒🥝"),
          animals: Array.from("🐯🐷🐼🐸🐵🐶🐱🐰"),
          vehicles: Array.from("🚕🚲🚌🚀🚁🚂🚒🚑"),
          foods: Array.from("🍔🍕🍟🍩🍰🍪🍜🍤"),
          "household objects": Array.from("🪑🛏🧺🧹🪴🛋🧸🪞"),
          "musical instruments": Array.from("🎸🎺🎻🥁🎷🪕🪗🎹"),
        };
        const category = Object.entries(categories).find(([name]) =>
          p.prompt.includes(name),
        );
        assert.ok(category, `Unknown question: ${p.prompt}`);
        const shown = p.tiles.filter((x) => category[1].includes(x));
        if (p.prompt.startsWith("How many"))
          assert.equal(p.key[0], String(shown.length));
        else
          assert.deepEqual(
            p.options.filter((x) => shown.includes(x)),
            p.key,
          );
      }
      const missing = puzzle({ ...defaults, level }, 0, q, modes[1]);
      assert.deepEqual(
        missing.tiles.filter((x) => !missing.remaining.includes(x)),
        missing.key,
      );
    }
});
test("object questions vary across rounds without repeating a prompt within a round", () => {
  for (let level = 0; level < 5; level++) {
    const { room } = setup();
    room.start({ ...defaults, level, rounds: 3, questions: 10, auto: false });
    const prompts = new Map<number, Set<string>>();
    let steps = 0;
    while (room.phase !== "finished" && steps++ < 250) {
      if (room.phase === "answer") {
        const seen = prompts.get(room.round) ?? new Set<string>();
        assert.ok(!seen.has(room.p!.prompt), room.p!.prompt);
        seen.add(room.p!.prompt);
        prompts.set(room.round, seen);
      }
      room.advance();
    }
    assert.equal(room.phase, "finished");
    assert.deepEqual(
      [...prompts.values()].map((set) => set.size),
      [10, 10, 10],
    );
    assert.ok(
      new Set(room.questionHistory.map((entry) => entry.kind)).size >= 10,
    );
    room.start({ ...defaults });
    assert.equal(room.questionHistory.length, 1);
  }
});
test("default rounds don't restart the same two-question script", () => {
  const { room } = setup();
  room.start({ ...defaults, auto: false });
  while (room.phase !== "finished") room.advance();
  assert.equal(
    new Set(room.questionHistory.map((entry) => entry.prompt)).size,
    6,
  );
  assert.ok(new Set(room.questionHistory.map((entry) => entry.kind)).size >= 5);
});
test("missing objects cycle through the board before repeating", () => {
  const { room } = setup();
  room.start({
    ...defaults,
    modes: [modes[1]],
    level: 0,
    questions: 10,
    rounds: 1,
  });
  while (room.phase !== "finished") room.advance();
  const answers = room.questionHistory.map((entry) => entry.answer);
  assert.equal(new Set(answers.slice(0, 4)).size, 4);
  assert.equal(new Set(answers.slice(4, 8)).size, 4);
  assert.ok(
    room.p!.tiles.every(
      (tile) => answers.filter((answer) => answer === tile).length >= 2,
    ),
  );
});
test("photo and answer keys only appear during their respective phases", () => {
  const { room, a, b } = setup();
  const photos = [
    {
      src: "data:image/jpeg;base64,AAAA",
      questions: [
        { prompt: "Who?", options: ["Ana", "Ben", "Cal", "Dan"], correct: 1 },
      ],
    },
  ];
  room.start({
    ...defaults,
    photos,
    modes: [modes[5]],
    speed: false,
    rounds: 1,
    auto: false,
  });
  assert.throws(() => room.act(a.id, { type: "next" }));
  room.advance();
  room.advance();
  assert.equal(room.view(a.id).memory?.photo, photos[0].src);
  room.advance();
  const v = room.view(a.id).memory!;
  assert.equal(v.photo, "");
  assert.deepEqual(v.key, []);
  room.act("host", { type: "pause" });
  assert.throws(() => room.act(a.id, { type: "answer", value: ["Ben"] }));
  room.act("host", { type: "pause" });
  room.act(a.id, { type: "answer", value: ["Ben"] });
  room.act(b.id, { type: "answer", value: ["Ana"] });
  assert.equal(a.score, 0);
  assert.throws(() => room.act(a.id, { type: "answer", value: ["Ana"] }));
  room.advance();
  room.advance();
  assert.equal(a.score, 400);
  assert.equal(b.score, 0);
  assert.deepEqual(room.view(b.id).memory?.key, ["Ben"]);
  room.advance();
  assert.equal(room.phase, "scores");
  assert.equal(room.end, 0);
  room.advance();
  assert.equal(room.result?.winner, "A");
  assert.throws(() => room.advance());
});
test("all generated modes run across multiple rounds with manual and timer transitions", () => {
  for (const mode of modes.slice(0, 5)) {
    const { room, a } = setup();
    room.start({ ...defaults, modes: [mode], progressive: true, speed: false });
    let steps = 0;
    while (room.phase !== "finished" && steps++ < 100) {
      if (room.phase === "answer") {
        assert.equal(room.view(a.id).memory?.key.length, 0);
        room.act(a.id, { type: "answer", value: room.p!.key });
      }
      room.end = Date.now() - 1;
      assert.ok(room.tick());
    }
    assert.equal(room.result?.value, 2 * (200 + 300 + 500 * 2));
  }
});
test("shuffle keeps every unique prize and banker rounds and caps", () => {
  const original = brief.prizes;
  const list = Array.from({ length: 10 }, () => shuffle(original));
  assert.ok(list.some((a) => a.some((v, i) => v !== original[i])));
  for (const a of list)
    assert.deepEqual(
      a.sort((x, y) => x - y),
      original,
    );
  assert.equal(banker([1, 50, 100], 0.5, 2000), 25);
  assert.equal(banker([400, 600], 1, 320), 320);
  assert.equal(banker([0.01, 0.02], 0.4, 320), 0.01);
});
test("reject invalid schedules, duplicate prizes, over-budget prizes and malformed commands", () => {
  for (const config of [
    { ...brief, schedule: [1, 2] },
    { ...brief, cap: 20 },
    { ...brief, prizes: brief.prizes.map(() => 1) },
  ])
    assert.ok(!action.safeParse({ type: "case", config }).success);
  assert.ok(!action.safeParse({ type: "pick", index: -1 }).success);
});
for (const classic of [false, true])
  test(
    "full " +
      (classic ? 26 : 16) +
      "-case round, roles, votes, swap and simulation",
    () => {
      for (const accept of [true, false]) {
        const { room, a, b } = setup();
        const config = { ...brief, ...format(classic), contestant: a.id };
        room.start(config);
        assert.throws(() => room.act(b.id, { type: "pick", index: 0 }));
        room.act(a.id, { type: "pick", index: 0 });
        assert.throws(() => room.act(a.id, { type: "pick", index: 0 }));
        assert.ok(!("values" in room.view(b.id).deal!));
        for (let i = 1; i <= config.prizes.length - 2; i++) {
          const turn = room.turn;
          room.act(a.id, { type: "pick", index: i });
          assert.throws(() => room.act(a.id, { type: "pick", index: i }, turn));
          room.advance();
          if (room.phase === "calling") {
            assert.equal(room.view(a.id).deal?.offer, 0);
            room.advance();
            room.act(b.id, { type: "vote", yes: true });
            assert.throws(() => room.act(b.id, { type: "vote", yes: false }));
            assert.throws(() => room.act(b.id, { type: "reject" }));
            assert.throws(() => room.act(a.id, { type: "vote", yes: true }));
            if (accept && !room.simulation) {
              room.act("host", { type: "offer", amount: 100 });
              assert.throws(() =>
                room.act(a.id, { type: "accept", amount: 99 }),
              );
              room.act(a.id, { type: "accept", amount: 100 });
              assert.equal(room.view(a.id).deal?.final, undefined);
              room.act("host", { type: "simulate" });
            } else room.act(a.id, { type: "reject" });
          }
        }
        assert.equal(room.phase, "final");
        room.act(a.id, { type: "swap" });
        assert.equal(room.result?.value, accept ? 100 : room.values.at(-1));
        assert.equal(room.view(a.id).deal?.final, room.values.at(-1));
        assert.equal(a.score, 0);
      }
    },
  );
test("30 players can all answer, scores survive switching and TV cannot control play", () => {
  const room = new Room();
  for (let i = 0; i < 30; i++) room.add("Player " + i, "🐼");
  assert.throws(() => room.add("Extra", "🐷"));
  room.start({ ...defaults, rounds: 1, questions: 1, speed: false });
  assert.throws(() => room.act("tv", { type: "next" }));
  room.advance();
  room.advance();
  room.advance();
  for (const p of room.players)
    room.act(p.id, { type: "answer", value: room.p!.key });
  assert.equal(room.view("tv").memory?.total, 30);
  room.advance();
  room.advance();
  room.advance();
  room.advance();
  room.act("host", { type: "end" });
  room.act("host", { type: "case", config: brief });
  assert.ok(room.players.every((p) => p.score === 400));
});
test("leading zeroes and paused timer are preserved, late answers rejected", () => {
  const { room, a, b } = setup();
  room.start({ ...defaults, modes: [modes[3]], speed: false });
  room.advance();
  room.advance();
  room.advance();
  room.p!.key = ["0", "0", "1", "2", "3", "4"];
  const end = room.end;
  room.act("host", { type: "pause" }, room.turn, end - 500);
  room.act("host", { type: "pause" }, room.turn, end + 500);
  assert.equal(room.end, end + 1000);
  room.act(
    a.id,
    { type: "answer", value: Array.from("001234") },
    room.turn,
    end + 600,
  );
  assert.throws(() =>
    room.act(
      b.id,
      { type: "answer", value: room.p!.key },
      room.turn,
      end + 1000,
    ),
  );
  room.advance();
  room.advance();
  assert.equal(a.score, 200);
});

import {
  presets,
  photoCount,
  combine,
  slotAt,
  spanAt,
  layoutSchema,
} from "../src/layouts";
import { cell, layout } from "../src/photoLayout";
test("every booth preset covers each tile exactly once with matching capture and export bounds", () => {
  for (const entry of presets) {
    const { grid } = layoutSchema.parse(entry);
    const { box, total } = layout(grid);
    const seen = new Set<number>();
    for (let raw = 0; raw < grid.rows * grid.cols; raw++) {
      const i = slotAt(grid, raw);
      seen.add(i);
      const [x, y, w, h] = spanAt(grid, i);
      assert.ok(
        x <= raw % grid.cols &&
          x + w > raw % grid.cols &&
          y <= Math.floor(raw / grid.cols) &&
          y + h > Math.floor(raw / grid.cols),
      );
      const rect = cell(box, grid, i);
      assert.ok(
        rect.x >= box.x &&
          rect.y >= box.y &&
          rect.w > 0 &&
          rect.h > 0 &&
          rect.x + rect.w <= box.x + box.w &&
          rect.y + rect.h <= box.y + box.h,
      );
    }
    assert.equal(seen.size, total);
  }
});
test("custom merges support reverse corners, overlap replacement and splitting", () => {
  const grid = { cols: 3, rows: 3, gap: 14 };
  const first = combine(grid, 4, 0);
  assert.equal(photoCount(first), 6);
  assert.equal(slotAt(first, 0), slotAt(first, 4));
  const replaced = combine(first, 1, 7);
  assert.equal(photoCount(replaced), 7);
  assert.equal(photoCount(combine(replaced, 4, 4)), 9);
  for (const merges of [
    [[0, 0, 4, 1]],
    [
      [0, 0, 2, 2],
      [1, 1, 2, 2],
    ],
    [[0, 0, -1, 2]],
  ]) {
    assert.equal(
      layoutSchema.safeParse({ name: "invalid", grid: { ...grid, merges } })
        .success,
      false,
    );
  }
});
test("layout dimensions round-trip and scale the photo bounds", () => {
  const output = { width: 1800, height: 1200, ppi: 300 };
  const entry = {
    name: "Landscape",
    grid: { cols: 3, rows: 2, gap: 20, output },
  };
  const { grid } = layoutSchema.parse(JSON.parse(JSON.stringify(entry)));
  assert.deepEqual(grid.output, output);
  const view = layout(grid);
  assert.equal(view.width, 1800);
  assert.equal(view.height, 1200);
  assert.equal(view.ppi, 300);
  const last = cell(view.box, grid, 5);
  assert.equal(last.x + last.w, view.box.x + view.box.w);
  assert.ok(last.y + last.h < view.height);
  for (const invalid of [
    { width: 0 },
    { height: 12.5 },
    { ppi: 0 },
    { width: 8192, height: 8192 },
  ]) {
    assert.ok(
      !layoutSchema.safeParse({
        ...entry,
        grid: { ...grid, output: { ...output, ...invalid } },
      }).success,
    );
  }
});
