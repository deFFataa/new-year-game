import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Trophy, PhoneCall, LockKeyhole } from "lucide-react";
import { modes, levels, type View } from "../shared/contracts";
import { host, tv, local, send, useParty } from "./store";
import { cue } from "./audio";
import { money, Modal } from "./common";
export function Timer({ s }: { s: View }) {
  const offset = useParty((v) => v.offset);
  const [now, set] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => set(Date.now()), 80);
    return () => clearInterval(timer);
  }, []);
  const n = Math.max(0, Math.ceil((s.end - (s.paused || now + offset)) / 1000));
  useEffect(() => {
    if (s.phase === "countdown" && n) cue(850 - n * 80);
  }, [n, s.phase]);
  return s.phase === "countdown" ? (
    <motion.div
      key={n}
      initial={{ scale: 0.6 }}
      animate={{ scale: 1 }}
      className="count"
    >
      {n || "Go!"}
    </motion.div>
  ) : (
    <b className="timer">{n}s</b>
  );
}
export function Ranking({ s }: { s: View }) {
  return (
    <div className="ranks">
      {[...s.players]
        .sort((a, b) => b.score - a.score)
        .map((p, i) => (
          <div key={p.id} className="row">
            <span>{i + 1}</span>
            {p.avatar} {p.name}
            <b className="ml-auto">{p.score}</b>
          </div>
        ))}
    </div>
  );
}
function Tiles({ tiles, size }: { tiles: string[]; size: number }) {
  return (
    <div
      className="tiles"
      style={{ gridTemplateColumns: "repeat(" + size + ",1fr)" }}
    >
      {tiles.map((v, i) => (
        <div key={i} className={v === "★" ? "selected" : ""}>
          {v}
        </div>
      ))}
    </div>
  );
}
function MemoryGame({ s }: { s: View }) {
  const m = s.memory!,
    phase = s.phase;
  const [answer, set] = useState<string[]>([]);
  const positions = m.mode === modes[4],
    can = !tv && (!host || local) && !m.submitted;
  const buttons = positions
    ? Array.from({ length: m.size ** 2 }, (_, i) => String(i))
    : m.options;
  const multi = m.count > 1;
  function choose(x: string) {
    if (!multi) return send({ type: "answer", value: [x] });
    if (positions && answer.includes(x)) set(answer.filter((t) => t !== x));
    else if (answer.length < m.count) set([...answer, x]);
  }
  return (
    <>
      <div className="eyebrow">
        Round {s.round + 1} / {m.rounds} · {levels[m.level]} · {m.mode}
      </div>
      {phase === "intro" && (
        <>
          <h1>{m.mode}</h1>
          <p>Get ready to memorize!</p>
        </>
      )}
      {phase === "countdown" && <Timer s={s} />}
      {phase === "study" && (
        <>
          <h2>
            Memorize this <Timer s={s} />
          </h2>
          {m.photo ? (
            <img className="photo" src={m.photo} />
          ) : (
            <Tiles tiles={m.tiles} size={m.size} />
          )}
        </>
      )}
      {phase === "answer" && (
        <>
          <h2>
            {m.prompt} <Timer s={s} />
          </h2>
          {!!m.tiles.length && <Tiles tiles={m.tiles} size={m.size} />}
          {m.submitted ? (
            <h3>Answer locked in!</h3>
          ) : (
            <>
              {multi && !positions && can && <h2>{answer.join(" ") || "…"}</h2>}
              <div
                className={"choices " + (positions ? "positions" : "")}
                style={{
                  gridTemplateColumns:
                    "repeat(" +
                    (positions ? m.size : m.options.length === 10 ? 3 : 2) +
                    ",1fr)",
                }}
              >
                {buttons.map((x) => (
                  <button
                    disabled={!can}
                    key={x}
                    className={
                      positions && answer.includes(x) ? "selected" : ""
                    }
                    onClick={() => choose(x)}
                  >
                    {positions ? (answer.includes(x) ? "★" : Number(x) + 1) : x}
                  </button>
                ))}
              </div>
              {multi && can && (
                <div className="row justify-center">
                  <button onClick={() => set(answer.slice(0, -1))}>Undo</button>
                  <button
                    disabled={answer.length !== m.count}
                    className="primary"
                    onClick={() => send({ type: "answer", value: answer })}
                  >
                    Submit {answer.length}/{m.count}
                  </button>
                </div>
              )}
            </>
          )}
          <p>
            Question {m.q + 1} · {m.total} answers received
          </p>
        </>
      )}
      {phase === "locked" && <h1>Answers locked</h1>}
      {phase === "reveal" && (
        <>
          <p>{m.prompt}</p>
          <h2>Correct answer</h2>
          {positions ? (
            <Tiles tiles={m.tiles} size={m.size} />
          ) : (
            <h1>{m.key.join(" ")}</h1>
          )}
          {(tv || (host && !local)) && (
            <div className="row flex-wrap justify-center">
              {m.awards.map((a) => {
                const p = s.players.find((p) => p.id === a.id);
                return (
                  <span key={a.id}>
                    {p?.avatar} {p?.name} +{a.points}
                  </span>
                );
              })}
            </div>
          )}
          {(!host || local) && !tv && (
            <h2>
              {m.earned ? "Correct! +" + m.earned : "No points this time"}
            </h2>
          )}
        </>
      )}
      {phase === "scores" && (
        <>
          <h2>Leaderboard</h2>
          <Ranking s={s} />
        </>
      )}
    </>
  );
}
function Offer({ s }: { s: View }) {
  const d = s.deal!,
    actor = host || s.me === d.contestant;
  const [amount, set] = useState(String(d.offer)),
    [confirm, C] = useState(false);
  const vote =
    !tv && !d.voted && d.vote && (!actor || (local && s.me !== d.contestant));
  const percent = d.votes ? Math.round((d.yes / d.votes) * 100) : 0;
  return (
    <div className="offer stack">
      {s.phase === "calling" ? (
        <>
          <PhoneCall className="mx-auto ringing" size={64} />
          <h2>Banker calling…</h2>
        </>
      ) : (
        <>
          <h3>Banker’s offer</h3>
          <h1>{money(d.offer, d.currency)}</h1>
          {d.vote && (
            <p>
              Audience ·{" "}
              {d.votes
                ? percent +
                  "% Deal / " +
                  (100 - percent) +
                  "% No Deal · " +
                  d.votes +
                  " votes"
                : "Waiting for votes"}
            </p>
          )}
          {vote && (
            <div className="row justify-center">
              <button onClick={() => send({ type: "vote", yes: true })}>
                Vote Deal
              </button>
              <button onClick={() => send({ type: "vote", yes: false })}>
                Vote No Deal
              </button>
            </div>
          )}
          {d.voted && <p>Vote counted</p>}
          {actor && (
            <div className="row justify-center">
              {!d.simulation && (
                <button className="primary" onClick={() => C(true)}>
                  DEAL
                </button>
              )}
              <button
                className="reject"
                onClick={() => send({ type: "reject" })}
              >
                {d.simulation ? "Continue" : "NO DEAL"}
              </button>
            </div>
          )}
          {confirm && (
            <Modal
              title={"Accept " + money(d.offer, d.currency) + "?"}
              close={() => C(false)}
            >
              <button
                className="primary"
                onClick={() => send({ type: "accept", amount: d.offer })}
              >
                Confirm deal
              </button>
            </Modal>
          )}
        </>
      )}
      {host && (
        <div className="row">
          <input
            aria-label="Offer"
            type="number"
            value={amount}
            onChange={(e) => set(e.target.value)}
          />
          <button
            onClick={() => send({ type: "offer", amount: Number(amount) })}
          >
            Publish offer
          </button>
        </div>
      )}
    </div>
  );
}
function CaseGame({ s }: { s: View }) {
  const d = s.deal!,
    p = s.players.find((x) => x.id === d.contestant),
    phase = s.phase,
    actor = host || s.me === d.contestant;
  const values = [...d.prizes].sort((a, b) => a - b);
  const last = d.opened.at(-1);
  const board = (a: number[]) => (
    <div className="prizes">
      {a.map((n) => (
        <div
          key={n}
          className={d.opened.some((v) => v.value === n) ? "out" : ""}
        >
          {money(n, d.currency)}
        </div>
      ))}
    </div>
  );
  return (
    <>
      <div className="eyebrow">
        {d.cash ? "Real cash" : "Virtual prizes"} · Round {s.round + 1} ·{" "}
        {values.length - d.opened.length} left
      </div>
      <h2>
        {p?.avatar} {p?.name}{" "}
        {d.personal >= 0 && <span className="timer">🔒 #{d.personal + 1}</span>}
      </h2>
      {d.simulation && (
        <p>What if? Payout locked at {money(d.paid!, d.currency)}</p>
      )}
      <div className="stage">
        {board(values.slice(0, values.length / 2))}
        <div className="stack justify-center">
          {phase === "calling" || phase === "offer" ? (
            <Offer s={s} />
          ) : phase === "final" ? (
            <>
              <h2>
                Keep #{d.personal + 1}
                {d.swap ? " or swap?" : "?"}
              </h2>
              {actor && (
                <>
                  <button
                    className="primary"
                    onClick={() => send({ type: "keep" })}
                  >
                    Keep
                  </button>
                  {d.swap && (
                    <button onClick={() => send({ type: "swap" })}>
                      Swap for #
                      {1 +
                        values.findIndex(
                          (_, i) =>
                            i !== d.personal &&
                            !d.opened.some((v) => v.index === i),
                        )}
                    </button>
                  )}
                </>
              )}
            </>
          ) : phase === "show" && last ? (
            <motion.div
              initial={d.animate ? { scale: 0.3, rotateX: 80 } : false}
              animate={{ scale: 1, rotateX: 0 }}
            >
              <h3>Case #{last.index + 1}</h3>
              <h1>{money(last.value, d.currency)}</h1>
            </motion.div>
          ) : (
            <>
              <h3>
                {phase === "choose"
                  ? "Choose your personal case"
                  : "Open " +
                    d.left +
                    " more " +
                    (d.left === 1 ? "case" : "cases")}
              </h3>
              <div
                className="cases"
                style={{
                  gridTemplateColumns:
                    "repeat(" + (values.length === 16 ? 4 : 5) + ",1fr)",
                }}
              >
                {values.map((_, i) => {
                  const out = d.opened.some((x) => x.index === i);
                  return (
                    <button
                      key={i}
                      disabled={out || !actor || d.personal === i}
                      className={out ? "out" : ""}
                      onClick={() => send({ type: "pick", index: i })}
                    >
                      {d.personal === i ? <LockKeyhole /> : i + 1}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
        {board(values.slice(values.length / 2))}
      </div>
    </>
  );
}
export function Game({ s }: { s: View }) {
  return (
    <section className="panel play stack text-center relative">
      {s.paused ? (
        <h1>Game paused</h1>
      ) : s.phase === "finished" && s.result ? (
        <>
          <div className="confetti">
            {Array.from({ length: 60 }, (_, i) => (
              <i
                key={i}
                style={{
                  left: ((i * 37) % 100) + "%",
                  animationDelay: (i % 12) * 0.13 + "s",
                }}
              />
            ))}
          </div>
          <Trophy className="mx-auto text-yellow-300" size={60} />
          <h2>{s.result.winner} wins!</h2>
          <h1>
            {s.memory
              ? s.result.value + " points"
              : money(s.result.value, s.result.currency)}
          </h1>
          {s.memory ? (
            <Ranking s={s} />
          ) : (
            <>
              <h3>
                {s.result.cash ? "Real cash" : "Virtual prize"}{" "}
                {s.deal?.paid ? "· Deal accepted" : ""}
              </h3>
              {s.deal?.final != null && (
                <p>
                  Case #{s.deal.personal + 1} held{" "}
                  {money(s.deal.final, s.deal.currency)}
                </p>
              )}
              {host &&
                s.deal?.whatIf &&
                s.deal.paid !== null &&
                !s.deal.simulation && (
                  <button onClick={() => send({ type: "simulate" })}>
                    Play out what if
                  </button>
                )}
            </>
          )}
        </>
      ) : s.memory ? (
        <MemoryGame key={s.turn} s={s} />
      ) : (
        <CaseGame key={s.turn} s={s} />
      )}
    </section>
  );
}
