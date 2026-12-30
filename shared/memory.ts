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
export function puzzle(
  c: Memory,
  round: number,
  q: number,
  mode: Memory["modes"][number],
  prior?: string[],
  photoRound = round,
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
    const outside = objects.filter((x) => !tiles.includes(x));
    const i = Math.floor(Math.random() * tiles.length);
    switch (q % 6) {
      case 0:
        choice("Which object was in the top-left corner?", tiles[0]);
        break;
      case 1:
        choice(
          "Which object was not shown?",
          outside[Math.floor(Math.random() * outside.length)],
        );
        break;
      case 2: {
        const count = tiles.filter((t) => groups[0].includes(t)).length;
        choice(
          "How many fruits did you see?",
          String(count),
          Array.from({ length: 4 }, (_, k) =>
            String(Math.max(0, count - 2) + k),
          ),
        );
        break;
      }
      case 3:
        choice("Which object was last in the bottom row?", tiles[n - 1]);
        break;
      case 4: {
        const j = i % cols === 0 ? i : i - 1;
        choice("What was immediately right of " + tiles[j] + "?", tiles[j + 1]);
        break;
      }
      default: {
        const instruments = tiles.filter((x) => groups[5].includes(x));
        if (instruments.length === 1)
          choice(
            "Which musical instrument was shown?",
            instruments[0],
            groups[5],
          );
        else
          choice(
            "What was in row " +
              (1 + Math.floor(i / cols)) +
              ", column " +
              ((i % cols) + 1) +
              "?",
            tiles[i],
          );
      }
    }
  } else if (mode === modes[1]) {
    const missing = shuffle(tiles)[0];
    remaining = tiles.map((t) => (t === missing ? "?" : t));
    choice("Which object is missing?", missing);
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
