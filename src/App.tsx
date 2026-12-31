import { createRoot } from "react-dom/client";
import { useState, useEffect, type ReactNode } from "react";
import { motion, MotionConfig } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import {
  Camera,
  Crown,
  Gamepad2,
  Volume2,
  VolumeX,
  Monitor,
  UsersRound,
  Play,
  Plus,
  History,
  Maximize,
  ChevronDown,
  Smartphone,
  Trash2,
  Pause,
  RotateCcw,
  Square,
  SkipForward,
  Music,
  Expand,
  Settings,
} from "lucide-react";
import {
  host,
  tv,
  role,
  initial,
  local,
  connect,
  send,
  warn,
  load,
  fresh,
  useParty,
} from "./store";
import { isMuted, mute, toggleMusic, hasTrack, playing } from "./audio";
import { avatars, type View, type Result } from "../shared/contracts";
import { Modal, Toggle, CopyText, money, musicError } from "./common";
import { Settings as Setup, type Game as Kind } from "./Settings";
import { Photobooth } from "./FourCuts";
import { Game } from "./Game";
import "@fontsource-variable/outfit";
import "./style.css";

function Sky() {
  return (
    <div className="sky" aria-hidden>
      {Array.from({ length: 145 }, (_, i) => (
        <i
          key={i}
          style={{
            left: ((i * 79.23) % 100) + "%",
            top: ((i * i * 8.733) % 100) + "%",
            opacity: 0.2 + (i % 6) * 0.12,
          }}
        />
      ))}
      {["gold", "purple", "blue", "pink"].map((c, i) => (
        <svg viewBox="-110 -110 220 220" key={c} className={c}>
          {Array.from({ length: 52 }, (_, j) => {
            const r = 55 + ((j * 23) % 45);
            return (
              <g key={j} transform={"rotate(" + (j * 360) / 52 + ")"}>
                <path
                  d={
                    "M 0 " +
                    (10 + ((j * 17) % 28)) +
                    " Q 0 " +
                    r * 0.7 +
                    " 3 " +
                    r
                  }
                  stroke="currentColor"
                  fill="none"
                  strokeWidth={j % 2 ? 1.4 : 0.8}
                  strokeDasharray={j % 3 ? "16 3 4 3 1 3" : "2 3"}
                />
                <circle
                  cx="3"
                  cy={r + 6}
                  r={j % 3 === 1 ? 1.7 : 1}
                  fill="currentColor"
                />
              </g>
            );
          })}
        </svg>
      ))}
    </div>
  );
}
function Join() {
  const [name, N] = useState(""),
    [code, C] = useState(initial),
    [avatar, A] = useState(avatars[0]);
  return (
    <form
      className="panel stack join"
      onSubmit={(e) => {
        e.preventDefault();
        connect({ role, code, name: name.trim() || undefined, avatar });
      }}
    >
      <h2>{tv ? "Connect TV" : "Join the party"}</h2>
      <label>
        Room code
        <input
          required
          value={code}
          maxLength={5}
          minLength={5}
          onChange={(e) => C(e.target.value.toUpperCase())}
        />
      </label>
      {!tv && (
        <>
          <label>
            Nickname
            <input
              required
              maxLength={18}
              value={name}
              onChange={(e) => N(e.target.value)}
            />
          </label>
          <div className="grid grid-cols-4 gap-2">
            {avatars.map((a) => (
              <button
                className={avatar === a ? "selected" : ""}
                type="button"
                key={a}
                onClick={() => A(a)}
              >
                {a}
              </button>
            ))}
          </div>
        </>
      )}
      <button className="primary">{tv ? "Connect" : "Join room"}</button>
    </form>
  );
}
function HistoryLog() {
  const log = load<Result[]>("results", []);
  return (
    <>
      {!log.length && <p>Finish a game to see results here.</p>}
      {[...new Set(log.filter((r) => r.cash).map((r) => r.currency))].map(
        (c) => (
          <h3 key={c}>
            Cash paid ·{" "}
            {money(
              log
                .filter((r) => r.cash && r.currency === c)
                .reduce((a, r) => a + r.value, 0),
              c,
            )}
          </h3>
        ),
      )}
      {log.map((r) => (
        <div key={r.id}>
          <p>
            {r.game === "memory"
              ? "Memory Mayhem"
              : r.cash
                ? "Mystery Briefcase · Cash"
                : "Mystery Briefcase · Virtual"}
          </p>
          {r.winner} ·{" "}
          {r.currency ? money(r.value, r.currency) : r.value + " pts"}
        </div>
      ))}
    </>
  );
}
function Players({ s }: { s: View }) {
  return (
    <>
      {s.players.map((p) => (
        <div key={p.id} className="row">
          <span className="grow">
            {p.avatar} {p.name}{" "}
            {p.demo ? "(demo)" : !p.online ? "(offline)" : ""}
          </span>
          {!s.deal && (
            <input
              aria-label={p.name + " points"}
              className="score"
              type="number"
              min={0}
              defaultValue={p.score}
              key={p.score}
              onBlur={(e) =>
                send({ type: "score", id: p.id, points: +e.target.value })
              }
            />
          )}
          {p.id !== s.me && p.id !== s.deal?.contestant && (
            <button
              aria-label={"Remove " + p.name}
              onClick={() => send({ type: "remove", id: p.id })}
            >
              <Trash2 />
            </button>
          )}
        </div>
      ))}
      {s.phase === "lobby" && (
        <>
          <button onClick={() => send({ type: "demo" })}>
            <Plus /> Add demo players
          </button>
          <button onClick={() => send({ type: "reset" })}>
            Reset memory points
          </button>
        </>
      )}
    </>
  );
}
function AudioPanel({ s }: { s?: View }) {
  const [, refresh] = useState(0);
  const toggle = (file?: File) => {
    toggleMusic(file)?.catch(musicError);
    refresh((x) => x + 1);
  };
  return (
    <>
      <Toggle
        name="Mute this device"
        on={isMuted()}
        set={() => {
          mute();
          refresh((x) => x + 1);
        }}
      />
      {host && s && (
        <>
          <Toggle
            name="Room sound effects"
            on={s.sound}
            set={(sound) => send({ type: "audio", volume: s.volume, sound })}
          />
          <label>
            Room volume · {s.volume}%
            <input
              type="range"
              value={s.volume}
              onChange={(e) =>
                send({ type: "audio", volume: +e.target.value, sound: s.sound })
              }
            />
          </label>
        </>
      )}
      <label>
        Background music on this device
        <input
          type="file"
          accept="audio/*"
          onChange={(e) => {
            if (e.target.files?.[0]) toggle(e.target.files[0]);
          }}
        />
      </label>
      {hasTrack() && (
        <button onClick={() => toggle()}>
          <Music />
          {playing() ? "Pause music" : "Play music"}
        </button>
      )}
    </>
  );
}
const games = [
  {
    key: "memory",
    title: (
      <>
        Memory
        <br />
        Mayhem
      </>
    ),
    description: "Memorize the grid and race to answer!",
    art: "memory",
  },
  {
    key: "case",
    title: (
      <>
        Mystery
        <br />
        Briefcase
      </>
    ),
    description: "Pick a case and beat the banker!",
    art: "case",
  },
] as const;
function App() {
  const { s, code, url, status, error } = useParty();
  const [booth, setBooth] = useState(location.pathname === "/photobooth");
  useEffect(() => {
    const sync = () => setBooth(location.pathname === "/photobooth");
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  useEffect(() => {
    document.title =
      "Salubong 2027 • " + (booth ? "Photo booth" : "Family Game Night");
    window.scrollTo(0, 0);
  }, [booth]);
  function navigate(open: boolean) {
    if (!open && history.state?.fromParty) {
      history.back();
      return;
    }
    if (open)
      history.pushState(
        { fromParty: true },
        "",
        "/photobooth" + location.search,
      );
    else history.replaceState(null, "", "/" + location.search);
    setBooth(open);
  }
  const [modal, set] = useState(""),
    [launch, L] = useState(false);
  useEffect(() => {
    if (s?.phase !== "lobby")
      set((v) => (v === "memory" || v === "case" ? "" : v));
  }, [s?.phase]);
  const close = () => {
    set("");
    warn("");
  };
  const show = (v: string) => {
    warn("");
    set(v);
  };
  const lobby = s?.phase === "lobby",
    online = s?.players.filter((p) => p.online) ?? [],
    me = s?.players.find((p) => p.id === s.me);
  const display = (title: string, child: ReactNode) => (
    <Modal title={title} close={close}>
      {child}
      {error && <p role="alert">{error}</p>}
    </Modal>
  );
  const setup = (game: Kind, start: boolean) => {
    L(start);
    show(game);
  };
  if (booth)
    return (
      <>
        <Sky />
        <Photobooth back={() => navigate(false)} />
      </>
    );
  const tvURL = "/?tv=" + code;
  const qrImage = (
    <QRCodeSVG className="qr" value={url} marginSize={3} size={256} />
  );
  const qr = (
    <>
      {qrImage}
      <strong className="code">{code}</strong>
    </>
  );
  return (
    <MotionConfig reducedMotion="user">
      <Sky />
      <header>
        <nav className="row">
          <div className="brand row mr-auto">
            <span>
              <Gamepad2 size={30} strokeWidth={2.5} />
            </span>
            <div>
              Salubong <b>2027</b>
            </div>
          </div>
          {!tv && (
            <button
              aria-label="Photo booth"
              className="booth-link"
              onClick={() => navigate(true)}
            >
              <Camera />
              <span className="wide">Photo booth</span>
            </button>
          )}
          <button
            className="sound"
            aria-label="Audio settings"
            onClick={() => show("audio")}
          >
            {isMuted() || (s && !s.sound) ? <VolumeX /> : <Volume2 />}
          </button>
          {host && !local && code && (
            <button onClick={() => show("tv")} aria-label="TV display">
              <Monitor />
              <span className="wide">TV Display</span>
            </button>
          )}
          {tv && (
            <button
              aria-label="Fullscreen"
              onClick={() =>
                document.fullscreenElement
                  ? document.exitFullscreen()
                  : document.documentElement.requestFullscreen()
              }
            >
              <Maximize />
            </button>
          )}
          {host ? (
            <button className="host" onClick={() => show("menu")}>
              <Crown />
              <span className="wide">Host</span>
              <ChevronDown size={16} />
            </button>
          ) : (
            me && (
              <button onClick={() => show("leave")}>
                {me.avatar} {me.name} · {me.score} pts
              </button>
            )
          )}
        </nav>
      </header>
      <main className={tv ? "tv" : ""}>
        {status && (
          <div className="panel stack text-center">
            {status}
            {host && <a href="/?local">Play on this device</a>}
          </div>
        )}
        {error && !modal && (
          <button className="error" onClick={() => warn("")}>
            {error} ×
          </button>
        )}
        {!s && !status && <Join />}
        {s && lobby && (
          <>
            <div className="hero">
              <div className="eyebrow">New Year’s Eve 2027</div>
              <h1>
                Family Game <em>Night</em>
              </h1>
            </div>
            {host ? (
              <>
                <div className="row sectionTitle">
                  <h2>Choose a game</h2>
                  <button
                    className="plain ml-auto"
                    onClick={() => show("history")}
                  >
                    <History />
                    Game history
                  </button>
                </div>
                <div className="games">
                  {games.map((g) => (
                    <motion.article
                      key={g.key}
                      className={g.key}
                      whileHover={{ y: -3 }}
                    >
                      <div className="art">
                        <img src={"/" + g.art + ".png"} alt="" />
                      </div>
                      <span className="badge">
                        <UsersRound size={16} />
                        {local ? "Single device" : "2–30 players"}
                      </span>
                      <h2>{g.title}</h2>
                      <p>{g.description}</p>
                      <div className="row">
                        <button
                          className="launch"
                          onClick={() => setup(g.key, true)}
                        >
                          <Play fill="currentColor" />
                          Start game
                        </button>
                        <button
                          aria-label={g.key + " settings"}
                          onClick={() => setup(g.key, false)}
                        >
                          <Settings size={21} />
                        </button>
                      </div>
                    </motion.article>
                  ))}
                </div>
                <section className="panel lobby">
                  {!local ? (
                    <div className="room row">
                      <button
                        className="qrBtn"
                        aria-label="Enlarge QR code"
                        onClick={() => show("qr")}
                      >
                        {qrImage}
                      </button>
                      <div>
                        <p>Room code</p>
                        <div className="row">
                          <strong className="code">{code}</strong>
                          <CopyText value={code} />
                        </div>
                        <button className="plain" onClick={() => show("qr")}>
                          <Expand size={15} />
                          Scan to join
                        </button>
                      </div>
                    </div>
                  ) : (
                    <h3>Single device</h3>
                  )}
                  <div className="roster">
                    {!local && (
                      <p role="status">
                        {online.length >= 2
                          ? "Ready to play! Choose Start game above."
                          : "Two players are enough — join on your phones, then choose Start game."}
                      </p>
                    )}
                    <div className="row">
                      <h3 className="row">
                        <UsersRound />
                        Players <small>{online.length}/30</small>
                      </h3>
                      <button
                        className="plain ml-auto"
                        onClick={() =>
                          s.players.length
                            ? show("players")
                            : send({ type: "demo" })
                        }
                      >
                        {s.players.length ? (
                          "Manage"
                        ) : (
                          <>
                            <Plus size={16} />
                            Add demo players
                          </>
                        )}
                      </button>
                    </div>
                    {!s.players.length ? (
                      <p className="waiting">
                        <span />
                        Waiting for players to join…
                      </p>
                    ) : (
                      <div className="row flex-wrap mt-4">
                        {s.players.map((p) => (
                          <span key={p.id}>
                            {p.avatar} {p.name}
                            {p.demo ? " · demo" : !p.online ? " · offline" : ""}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
                <footer className="row justify-center">
                  {!local && (
                    <a href="/?join">
                      <Smartphone />
                      Join a room
                    </a>
                  )}
                  <a href={local ? "/" : "/?local"}>
                    <Gamepad2 />
                    {local ? "Multiplayer lobby" : "Play on one device"}
                  </a>
                </footer>
              </>
            ) : (
              <section className="panel stack items-center text-center">
                {tv ? (
                  qr
                ) : (
                  <h2>
                    {me?.avatar} Welcome, {me?.name}!
                  </h2>
                )}
                <p>Waiting for the host to start · {online.length} joined</p>
                <h3>{online.map((p) => p.avatar + " " + p.name).join("　")}</h3>
              </section>
            )}
          </>
        )}
        {s && !lobby && (
          <>
            <Game s={s} />
            {host && (
              <div className="row controls flex-wrap justify-center">
                {s.phase !== "finished" && (
                  <>
                    <button onClick={() => send({ type: "pause" })}>
                      {s.paused ? <Play /> : <Pause />}
                      {s.paused ? "Resume" : "Pause"}
                    </button>
                    {!s.paused &&
                      (s.memory || ["calling", "show"].includes(s.phase)) && (
                        <button onClick={() => send({ type: "next" })}>
                          <SkipForward />
                          Next
                        </button>
                      )}
                    <button onClick={() => show("players")}>
                      <UsersRound />
                      Players
                    </button>
                  </>
                )}
                <button onClick={() => show("restart")}>
                  <RotateCcw />
                  Restart
                </button>
                <button
                  onClick={() =>
                    s.phase === "finished" ? send({ type: "end" }) : show("end")
                  }
                >
                  <Square />
                  {s.phase === "finished" ? "Back to lobby" : "End game"}
                </button>
              </div>
            )}
          </>
        )}
      </main>
      {modal === "audio" && display("Audio settings", <AudioPanel s={s} />)}
      {modal === "tv" &&
        display(
          "TV display",
          <>
            <p>
              On your TV, open {url.split("?")[0]}?tv and enter the room code.
            </p>
            <h2>{code}</h2>
            <a
              className="primary"
              href={tvURL}
              target="_blank"
              rel="noreferrer"
            >
              Open TV display <Monitor />
            </a>
          </>,
        )}
      {modal === "menu" &&
        display(
          "Host menu",
          <>
            <a href={local ? "/" : "/?local"}>
              {local ? "Multiplayer" : "Play on one device"}
            </a>
            <a href="/?join">Join a room</a>
            <button onClick={() => show("history")}>Game history</button>
            <button onClick={() => show("fresh")}>Create new room</button>
          </>,
        )}
      {modal === "qr" &&
        display(
          "Scan to join",
          <div className="stack items-center">
            {qr}
            <p>{url}</p>
            <CopyText value={url} label="Copy link" />
          </div>,
        )}
      {modal === "history" && display("Game history", <HistoryLog />)}
      {modal === "players" && s && display("Manage players", <Players s={s} />)}
      {["restart", "end", "fresh", "leave"].includes(modal) &&
        display(
          modal === "fresh"
            ? "Leave and create a new room?"
            : modal === "leave"
              ? "Leave this room?"
              : modal === "restart"
                ? "Restart this game?"
                : "End this game?",
          <button
            className="primary"
            onClick={() => {
              if (modal === "fresh" || modal === "leave") fresh();
              else send({ type: modal === "restart" ? "restart" : "end" });
              close();
            }}
          >
            Confirm
          </button>,
        )}
      {(modal === "memory" || modal === "case") && s && lobby && (
        <Setup game={modal} launch={launch} close={close} players={s.players} />
      )}
    </MotionConfig>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
