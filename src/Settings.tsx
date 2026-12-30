import { useState } from "react";
import {
  modes,
  levels,
  seconds,
  defaults,
  brief,
  format,
  action,
  type Memory,
  type Deal,
  type Player,
} from "../shared/contracts";
import { load, save, send, useParty } from "./store";
import { Modal, NumberField, Toggle } from "./common";
const emptyQuestion = () => ({
  prompt: "",
  options: ["", "", "", ""],
  correct: 0,
});
async function resize(file: File) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas"),
    ratio = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  canvas.width = bitmap.width * ratio;
  canvas.height = bitmap.height * ratio;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.74);
}
function Photos({
  photos,
  set,
}: {
  photos: Memory["photos"];
  set: (v: Memory["photos"]) => void;
}) {
  const update = () => set([...photos]);
  return (
    <>
      <label>
        Session photos (up to 6, one per photo round)
        <input
          type="file"
          accept="image/*"
          disabled={photos.length >= 6}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f)
              try {
                const src = await resize(f);
                if (src.length > 800000) throw Error();
                set([...photos, { src, questions: [emptyQuestion()] }]);
              } catch {
                alert("Choose a smaller image in a supported format.");
              }
          }}
        />
      </label>
      {photos.map((p, i) => (
        <div className="panel stack" key={i}>
          <img className="max-h-40 object-contain" src={p.src} />
          {p.questions.map((q, k) => (
            <div key={k} className="stack">
              <input
                aria-label="Photo question"
                placeholder="Question"
                value={q.prompt}
                onChange={(e) => {
                  q.prompt = e.target.value;
                  update();
                }}
              />
              Select the correct choice
              {q.options.map((v, j) => (
                <div className="row" key={j}>
                  <input
                    type="radio"
                    aria-label={"Correct choice " + (j + 1)}
                    checked={j === q.correct}
                    onChange={() => {
                      q.correct = j;
                      update();
                    }}
                  />
                  <input
                    placeholder={"Choice " + (j + 1)}
                    value={v}
                    onChange={(e) => {
                      q.options[j] = e.target.value;
                      update();
                    }}
                  />
                </div>
              ))}
              {k > 0 && (
                <button
                  onClick={() => {
                    p.questions.splice(k, 1);
                    update();
                  }}
                >
                  Remove question
                </button>
              )}
            </div>
          ))}
          <button
            disabled={p.questions.length >= 10}
            onClick={() => {
              p.questions.push(emptyQuestion());
              update();
            }}
          >
            Add question
          </button>
          <button onClick={() => set(photos.filter((x) => x !== p))}>
            Remove photo
          </button>
        </div>
      ))}
    </>
  );
}
// Never put image data or custom questions in localStorage.
let pending: Memory["photos"] = [];
export type Game = "memory" | "case";
export function Settings({
  game,
  close,
  players,
  launch,
}: {
  game: Game;
  close: () => void;
  players: Player[];
  launch: boolean;
}) {
  const [m, M] = useState(() => ({
      ...load("memory", defaults),
      photos: structuredClone(pending),
    })),
    [d, D] = useState(() => {
      const saved = load("case", brief);
      return players.some((p) => p.online && p.id === saved.contestant)
        ? saved
        : { ...saved, contestant: "" };
    });
  const [schedule, S] = useState(d.schedule.join(", ")),
    [error, E] = useState("");
  const setM = (v: Partial<Memory>) => M({ ...m, ...v }),
    setD = (v: Partial<Deal>) => D({ ...d, ...v });
  const serverError = useParty((s) => s.error);
  function done(start: boolean) {
    if (start && !players.some((p) => p.online))
      return E("Join on a phone or add demo players first.");
    const a =
      game === "memory"
        ? { type: game, config: m }
        : {
            type: game,
            config: { ...d, schedule: schedule.split(",").map(Number) },
          };
    const parsed = action.safeParse(a);
    if (!parsed.success)
      return E(
        game === "memory"
          ? "Check durations and modes. Photo rounds need an image, question and four unique choices."
          : "Use unique positive prizes within budget, and at least two rounds totaling " +
              (d.prizes.length - 2) +
              " openings. Check all fields.",
      );
    if (game === "memory") {
      save(game, { ...m, photos: [] });
      pending = start ? [] : m.photos;
    } else save(game, a.config);
    if (start) send(parsed.data);
    else close();
  }
  return (
    <Modal
      close={close}
      title={game === "memory" ? "Memory Mayhem" : "Mystery Briefcase"}
    >
      {game === "memory" ? (
        <>
          <p>
            Family Memory Challenge · Study the screen, then answer on your
            device. Correct answers earn {[100, 200, 300, 500, 1000][m.level]}{" "}
            points at this level.
          </p>
          <h3>Game modes</h3>
          <div className="grid grid-cols-2 gap-2">
            {modes.map((mode) => (
              <button
                className={m.modes.includes(mode) ? "selected" : ""}
                key={mode}
                onClick={() =>
                  setM({
                    modes: m.modes.includes(mode)
                      ? m.modes.filter((x) => x !== mode)
                      : [...m.modes, mode],
                  })
                }
              >
                {mode}
              </button>
            ))}
          </div>
          <p>
            Modes cycle in selection order. Sequence and position questions get
            fresh patterns.
          </p>
          {m.modes.includes(modes[5]) && (
            <Photos photos={m.photos} set={(photos) => setM({ photos })} />
          )}
          <label>
            Difficulty
            <select
              value={m.level}
              onChange={(e) => setM({ level: +e.target.value })}
            >
              {levels.map((l, i) => (
                <option value={i} key={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <NumberField
              name="Rounds"
              max={30}
              n={m.rounds}
              set={(rounds) => setM({ rounds })}
            />
            <NumberField
              name="Questions / round"
              max={10}
              n={m.questions}
              set={(questions) => setM({ questions })}
            />
            <NumberField
              name={"Study seconds (0 = default, " + seconds[m.level] + "s)"}
              min={0}
              n={m.study}
              set={(study) => setM({ study })}
            />
            <NumberField
              name="Answer seconds"
              n={m.answer}
              set={(answer) => setM({ answer })}
            />
          </div>
          {(
            [
              ["random", "Random mode each round"],
              ["progressive", "Increase difficulty each round"],
              ["speed", "Speed bonus"],
              ["double", "Double final round"],
              ["auto", "Automatic next round"],
            ] as const
          ).map(([k, name]) => (
            <Toggle
              key={k}
              name={name}
              on={m[k]}
              set={(v) => setM({ [k]: v })}
            />
          ))}
        </>
      ) : (
        <>
          <p>
            Keep a mystery case, open the others and decide when to take the
            banker’s offer. Audience votes are advisory.
          </p>
          <label>
            Contestant
            <select
              value={d.contestant}
              onChange={(e) => setD({ contestant: e.target.value })}
            >
              <option value="">Random player</option>
              {players
                .filter((p) => p.online)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.avatar} {p.name}
                  </option>
                ))}
            </select>
          </label>
          <div className="row">
            {[16, 26].map((n) => (
              <button
                key={n}
                className={d.prizes.length === n ? "selected" : ""}
                onClick={() => {
                  const f = format(n === 26);
                  setD(f);
                  S(f.schedule.join(", "));
                }}
              >
                {n === 16 ? "Quick" : "Classic"} · {n}
              </button>
            ))}
          </div>
          <Toggle
            name={d.cash ? "Real cash payout" : "Virtual prizes"}
            on={d.cash}
            set={(cash) => setD({ cash })}
          />
          <div className="grid grid-cols-2 gap-3">
            <label>
              Currency
              <select
                value={d.currency}
                onChange={(e) =>
                  setD({ currency: e.target.value as Deal["currency"] })
                }
              >
                {["PHP", "USD", "EUR", "GBP", "JPY"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <NumberField
              name="Max payout"
              n={d.cap}
              max={1e8}
              set={(cap) => setD({ cap })}
            />
          </div>
          <details>
            <summary>Customize prizes</summary>
            <div className="grid grid-cols-4 gap-2">
              {d.prizes.map((v, i) => (
                <input
                  key={i}
                  aria-label={"Prize " + (i + 1)}
                  type="number"
                  step=".01"
                  value={Number.isNaN(v) ? "" : v}
                  onChange={(e) =>
                    setD({
                      prizes: d.prizes.map((x, j) =>
                        i === j ? e.target.valueAsNumber : x,
                      ),
                    })
                  }
                />
              ))}
            </div>
          </details>
          <label>
            Openings per round · total {d.prizes.length - 2}
            <input value={schedule} onChange={(e) => S(e.target.value)} />
          </label>
          <h3>Banker generosity</h3>
          <div className="grid grid-cols-3 gap-2">
            {d.rates.map((v, i) => (
              <NumberField
                key={i}
                name={["Early %", "Middle %", "Late %"][i]}
                max={200}
                n={Math.round(v * 100)}
                set={(n) =>
                  setD({
                    rates: d.rates.map((x, j) => (i === j ? n / 100 : x)),
                  })
                }
              />
            ))}
          </div>
          {(
            [
              ["manual", "Wait for host to publish offers"],
              ["vote", "Audience voting"],
              ["swap", "Allow final swap"],
              ["whatIf", "Allow what-if play"],
              ["animate", "Opening animations"],
            ] as const
          ).map(([k, name]) => (
            <Toggle
              key={k}
              name={name}
              on={d[k]}
              set={(v) => setD({ [k]: v })}
            />
          ))}
        </>
      )}
      {!players.some((p) => p.online) && (
        <button onClick={() => send({ type: "demo" })}>Add demo players</button>
      )}
      {(error || serverError) && <p role="alert">{error || serverError}</p>}
      <div className="row sticky bottom-0 bg-[#0c303a] py-2">
        {!launch && <button onClick={() => done(false)}>Save settings</button>}
        <button className="primary grow" onClick={() => done(true)}>
          Start game
        </button>
      </div>
    </Modal>
  );
}
