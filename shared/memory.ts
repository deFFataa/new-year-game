import { modes, symbols, type Memory } from "./contracts";
export function shuffle<T>(items: readonly T[]) {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const groups = [
  "🍎🍌🍇🍓🍉🍍🍒🥝",
  "🐯🐷🐼🐸🐵🐶🐱🐰",
  "🚕🚲🚌🚀🚁🚂🚒🚑",
  "🍔🍕🍟🍩🍰🍪🍜🍤",
  "🪑🛏🧺🧹🪴🛋🧸🪞",
  "🎸🎺🎻🥁🎷🪕🪗🎹",
].map((s) => Array.from(s));
const objects = groups.flat();
export function points(level: number, fraction: number, double: boolean) {
  return (
    ([100, 200, 300, 500, 1000][level] +
      Math.round(Math.max(0, Math.min(1, fraction)) * 50)) *
    (double ? 2 : 1)
  );
}
export type QuestionHistory = {
  kind: string;
  prompt: string;
  answer: string;
  round: number;
}[];
const categoryNames = [
  "fruits",
  "animals",
  "vehicles",
  "foods",
  "household objects",
  "musical instruments",
];

export function puzzle(
  c: Memory,
  round: number,
  q: number,
  mode: Memory["modes"][number],
  prior?: string[],
  photoRound = round,
  history: QuestionHistory = [],
) {
  const level = Math.min(4, c.level + (c.progressive ? round : 0)),
    n = [4, 8, 12, 16, 25][level],
    len = [4, 6, 8, 10, 12][level],
    cols = Math.ceil(Math.sqrt(n));
  let tiles = prior ?? shuffle(objects).slice(0, n),
    prompt = "",
    options: string[] = [],
    key: string[] = [],
    remaining: string[] = [],
    photo = "",
    size = cols;
  const choice = (text: string, correct: string, pool = tiles) => {
    prompt = text;
    key = [correct];
    options = shuffle([
      correct,
      ...shuffle(pool.filter((x) => x !== correct)).slice(0, 3),
    ]);
  };
  if (mode === modes[0]) {
    type Candidate = {
      kind: string;
      prompt: string;
      answer: string;
      pool: string[];
    };
    const candidates: Candidate[] = [];
    const add = (
      kind: string,
      prompt: string,
      answer: string,
      pool = tiles,
    ) => {
      if (new Set(pool.filter((x) => x !== answer)).size >= 3)
        candidates.push({ kind, prompt, answer, pool });
    };
    const outside = objects.filter((x) => !tiles.includes(x));
    for (const answer of outside)
      add("absent", "Which object was not shown?", answer);
    for (const answer of tiles)
      add("present", "Which object appeared in the grid?", answer, outside);
    for (let i = 0; i < tiles.length; i++) {
      const row = Math.floor(i / cols),
        col = i % cols;
      add(
        "coordinate",
        `What was in row ${row + 1}, column ${col + 1}?`,
        tiles[i],
      );
      const neighbors = [
        ["left", col > 0 ? i - 1 : -1],
        ["right", col + 1 < cols ? i + 1 : -1],
        ["above", i - cols],
        ["below", i + cols],
      ] as const;
      for (const [direction, target] of neighbors) {
        if (target < 0 || target >= tiles.length) continue;
        const relation =
          direction === "left" || direction === "right"
            ? `${direction} of`
            : direction;
        add(
          direction,
          `What was immediately ${relation} ${tiles[i]}?`,
          tiles[target],
        );
      }
    }
    for (let row = 0; row < Math.ceil(tiles.length / cols); row++) {
      const rowTiles = tiles.slice(row * cols, (row + 1) * cols);
      for (const answer of rowTiles)
        add(
          "row",
          `Which object was in row ${row + 1}?`,
          answer,
          objects.filter((x) => !rowTiles.includes(x)),
        );
    }
    for (let col = 0; col < cols; col++) {
      const colTiles = tiles.filter((_, i) => i % cols === col);
      for (const answer of colTiles)
        add(
          "column",
          `Which object was in column ${col + 1}?`,
          answer,
          objects.filter((x) => !colTiles.includes(x)),
        );
    }
    groups.forEach((group, index) => {
      const shown = tiles.filter((x) => group.includes(x));
      // Ask about categories players actually saw, instead of repeated zero counts.
      if (shown.length) {
        const count = shown.length;
        add(
          "count",
          `How many ${categoryNames[index]} did you see?`,
          String(count),
          Array.from({ length: 4 }, (_, k) =>
            String(Math.max(0, count - 2) + k),
          ),
        );
        for (const answer of shown)
          add(
            "category",
            `Which of these ${categoryNames[index]} appeared in the grid?`,
            answer,
            group.filter((x) => !tiles.includes(x)),
          );
      }
    });
    // Prefer unused prompts, then balance question families across the whole game.
    // Within a round, exhaust fresh prompts before repeating any of them.
    const freshInRound = candidates.filter(
      (candidate) =>
        !history.some(
          (entry) => entry.round === round && entry.prompt === candidate.prompt,
        ),
    );
    const available = freshInRound.length ? freshInRound : candidates;
    const freshInGame = available.filter(
      (candidate) =>
        !history.some((entry) => entry.prompt === candidate.prompt),
    );
    const pool = freshInGame.length ? freshInGame : available;
    const kinds = [...new Set(pool.map((candidate) => candidate.kind))];
    const uses = (kind: string) =>
      history.filter((entry) => entry.kind === kind).length;
    const fewest = Math.min(...kinds.map(uses));
    const kind = shuffle(kinds.filter((kind) => uses(kind) === fewest))[0];
    const selected = shuffle(
      pool.filter((candidate) => candidate.kind === kind),
    )[0];
    choice(selected.prompt, selected.answer, selected.pool);
    history.push({ kind, prompt, answer: selected.answer, round });
  } else if (mode === modes[1]) {
    const uses = (tile: string) =>
      history.filter(
        (entry) =>
          entry.kind === "missing" &&
          entry.round === round &&
          entry.answer === tile,
      ).length;
    const fewest = Math.min(...tiles.map(uses));
    const missing = shuffle(tiles.filter((tile) => uses(tile) === fewest))[0];
    remaining = tiles.map((t) => (t === missing ? "?" : t));
    choice("Which object is missing?", missing);
    history.push({ kind: "missing", prompt, answer: missing, round });
  } else if (mode === modes[2] || mode === modes[3]) {
    options = mode === modes[2] ? symbols : Array.from("1234567890");
    tiles = key = Array.from(
      { length: len },
      () => options[Math.floor(Math.random() * options.length)],
    );
    size = len > 6 ? len / 2 : len;
    prompt =
      "Repeat the " +
      len +
      " " +
      (mode === modes[2] ? "symbols" : "digits") +
      " in order";
  } else if (mode === modes[4]) {
    size = [3, 3, 4, 5, 5][level];
    key = shuffle(Array.from({ length: size ** 2 }, (_, i) => String(i)))
      .slice(0, [3, 4, 6, 8, 10][level])
      .sort();
    tiles = Array.from({ length: size ** 2 }, (_, i) =>
      key.includes(String(i)) ? "★" : "",
    );
    prompt = "Select the " + key.length + " highlighted tiles";
  } else {
    const p = c.photos[photoRound % c.photos.length],
      question = p.questions[q % p.questions.length];
    photo = p.src;
    tiles = [];
    choice(
      question.prompt,
      question.options[question.correct],
      question.options,
    );
  }
  return { level, tiles, prompt, options, key, remaining, photo, size, mode };
}
