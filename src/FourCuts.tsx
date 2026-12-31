import { PhotoSettings } from "./PhotoSettings";
import { SavePhoto } from "./SavePhoto";
import { type OutputSize } from "./layouts";
import { LayoutPicker } from "./LayoutPicker";
import { defaultGrid, slotAt, type Grid } from "./layouts";
import {
  useEffect,
  useState,
  useRef,
  useEffectEvent,
  type ChangeEvent,
  type CSSProperties,
} from "react";
import {
  ArrowLeft,
  Camera,
  Check,
  Download,
  Grid2x2,
  Images,
  Printer,
  RotateCcw,
  Sparkles,
  Timer,
} from "lucide-react";
import {
  cell,
  classicText,
  layout,
  renderLayout,
  loadFrame,
  frameTemplates,
  type Frame,
  type Pictures,
} from "./photoLayout";
import {
  useCamera,
  shotFrom,
  readImage,
  canvasFile,
  canShareFile,
  downloadFile,
} from "./capture";
import "./four-cuts.css";

const colors = {
  White: "#fffdf8",
  Ink: "#23262e",
  Aqua: "#85cec8",
  Blush: "#ffc6d4",
  Lilac: "#d9cbff",
  Butter: "#ffe696",
};
const looks = {
  Original: "none",
  Soft: "contrast(.88) brightness(1.09) saturate(.92)",
  Film: "sepia(.29) contrast(1.08) saturate(1.15)",
  "B&W": "grayscale(1) contrast(1.12)",
};
type Color = keyof typeof colors;
type Look = keyof typeof looks;
const poses = ["Peace signs!", "Make a heart", "Silly faces!", "Big smiles!"];
const slots = [0, 1, 2, 3];

const draft = {
  pictures: new Map() as Pictures,
  color: "White" as Color,
  look: "Original" as Look,
  caption: "Salubong 2027",
  text: classicText,
  date: "",
  delay: 3,
  grid: defaultGrid,
  frame: undefined as Frame | undefined,
  custom: undefined as Frame | undefined,
};
const dateLabel = () =>
  new Date()
    .toLocaleDateString("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
    .replaceAll("-", ".");

function Samples({ color, look }: { color: Color; look: Look }) {
  return (
    <div className="samples" aria-label="Example four-photo strips">
      {[true, false].map((rear) => (
        <div
          key={String(rear)}
          className={rear ? "sample rear" : "sample front"}
          style={
            rear
              ? undefined
              : {
                  background: colors[color],
                  color: color === "Ink" ? "white" : "#163a3a",
                }
          }
        >
          {slots.map((i) => (
            <div
              key={i}
              style={{
                backgroundPosition:
                  (i % 2 ? "right" : "left") + " " + (i < 2 ? "top" : "bottom"),
                filter: rear ? "grayscale(1)" : looks[look],
              }}
            />
          ))}
          <b>Salubong 2027</b>
          <span>✦　2027.01.01　✦</span>
        </div>
      ))}
      <svg className="love" viewBox="0 0 110 100" aria-hidden>
        <path
          d="M45 87C-17 35 11 -12 48 38C94 -14 128 35 45 87Z"
          stroke="#f77790"
          strokeWidth="7"
          fill="none"
          strokeLinecap="round"
        />
      </svg>
      <div className="gleam" aria-hidden>
        ✦
      </div>
      <div className="gleam second" aria-hidden>
        ✧
      </div>
    </div>
  );
}

export function Photobooth({ back }: { back: () => void }) {
  const [savedFile, setSavedFile] = useState<File>();
  const [saving, setSaving] = useState(false);
  async function savePhoto(canvas: HTMLCanvasElement, name: string) {
    setSaving(true);
    setError("");
    setSavedFile(undefined);
    try {
      const file = await canvasFile(canvas, name);
      setSavedFile(file);
      if (!canShareFile(file)) downloadFile(file);
    } catch {
      setError(
        "Could not save this image. Please try again or choose a smaller photo size.",
      );
    } finally {
      setSaving(false);
    }
  }
  const [grid, setGrid] = useState(draft.grid);
  const [text, setText] = useState(draft.text);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [fontsReady, markFontsReady] = useState(0);
  useEffect(() => {
    let cancelled = false;
    document.fonts
      .load("16px " + text.family)
      .then(() => {
        if (!cancelled) markFontsReady((n) => n + 1);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [text.family]);
  const [editing, setEditing] = useState(false);
  const [frame, setFrame] = useState(draft.frame);
  const [custom, setCustom] = useState(draft.custom);
  const [base, setBase] = useState<Frame>();
  useEffect(() => {
    loadFrame(frameTemplates[0].src)
      .then(setBase)
      .catch(() => setError("Could not load the Salubong frame."));
  }, []);
  const printableFrame = frame?.src ? frame : base;
  async function chooseFrame(src: string) {
    setBusy(true);
    try {
      changeGrid(grid, src === base?.src ? base : await loadFrame(src));
    } catch {
      setError("Could not open this frame. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  const video = useRef<HTMLVideoElement>(null),
    strip = useRef<HTMLCanvasElement>(null);
  const [pictures, setPictures] = useState(draft.pictures),
    [color, setColor] = useState(draft.color),
    [look, setLook] = useState(draft.look),
    [caption, setCaption] = useState(draft.caption),
    [date, setDate] = useState(draft.date);
  const [delay, setDelay] = useState(draft.delay),
    [camera, setCamera] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [selected, select] = useState<number | null>(null),
    [count, setCount] = useState(0);
  const live = useCamera(camera, video, setCamera, setError);
  const {
    box,
    total,
    width,
    height,
    ppi,
    strip: isStrip,
  } = layout(grid, frame);
  const filled = Array.from(pictures.keys()).filter((i) => i < total).length;
  const complete = filled === total;
  const current = selected ?? firstFree(pictures);
  const available = selected === null ? total - filled : 1;
  const photo = selected !== null ? pictures.get(selected) : undefined;
  const showPaper =
    !!grid.output ||
    settingsOpen ||
    !!pictures.size ||
    !!frame ||
    grid.cols !== 1 ||
    grid.rows !== 4 ||
    !!grid.merges?.length ||
    editing ||
    selected !== null;
  const native = !!navigator.mediaDevices?.getUserMedia;
  const size = cell(box, grid, current);
  function firstFree(map: Pictures) {
    let index = 0;
    while (map.has(index)) index++;
    return index;
  }
  useEffect(() => {
    Object.assign(draft, {
      pictures,
      color,
      look,
      caption,
      text,
      date,
      delay,
      grid,
      frame,
      custom,
    });
    if (strip.current)
      renderLayout(
        strip.current,
        grid,
        frame,
        pictures,
        colors[color],
        color === "Ink" ? "#fffdf8" : "#123638",
        looks[look],
        caption,
        date,
        text,
      );
  }, [
    pictures,
    color,
    look,
    caption,
    date,
    delay,
    grid,
    frame,
    custom,
    camera,
    showPaper,
    text,
    fontsReady,
  ]);

  function resize(output?: OutputSize) {
    const next = { ...grid, output };
    const bounds = layout(next, frame).box;
    if (bounds.w < grid.cols || bounds.h < grid.rows)
      return "Choose a larger size so every cell has at least one pixel.";
    setGrid(next);
    return "";
  }
  function changeGrid(next: Grid, overlay: Frame | null = frame ?? null) {
    const bounds = layout(next, overlay ?? undefined).box;
    if (
      !Number.isInteger(next.cols) ||
      !Number.isInteger(next.rows) ||
      next.cols < 1 ||
      next.rows < 1 ||
      next.cols > bounds.w ||
      next.rows > bounds.h
    ) {
      setError(
        "Use positive whole numbers. Each cell needs at least one pixel inside the frame.",
      );
      return;
    }
    setError("");
    select(null);
    setGrid(next);
    setFrame(overlay ?? undefined);
  }
  function storeImages(images: ReturnType<typeof shotFrom>[]) {
    const next = new Map(pictures);
    let index = selected ?? 0;
    for (const image of images) {
      if (selected === null) while (next.has(index)) index++;
      next.set(index, image);
    }
    if (index >= total) {
      const rows = grid.rows + Math.ceil((index + 1 - total) / grid.cols);
      const expanded = { ...grid, rows };
      if (rows > layout(expanded, frame).box.h) {
        setError("Increase the column count to fit these photos.");
        return;
      }
      setGrid(expanded);
    }
    setPictures(next);
    select(null);
    if (!date) setDate(dateLabel());
  }
  async function upload(e: ChangeEvent<HTMLInputElement>, overlay = false) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;
    setBusy(true);
    setError("");
    try {
      if (overlay) {
        const next = await loadFrame(files[0]);
        setCustom(next);
        changeGrid(grid, next);
      } else {
        const images = [];
        for (const file of files) images.push(shotFrom(await readImage(file)));
        storeImages(images);
      }
    } catch (err) {
      setError(
        err instanceof Error && err.name === "Error"
          ? err.message
          : "Could not open this image. Try a different file.",
      );
    } finally {
      setBusy(false);
    }
  }
  function stop() {
    setCount(0);
    setCamera(false);
  }
  function snap() {
    const player = video.current;
    if (!player?.videoWidth || player.readyState < 2) {
      stop();
      setError("Camera interrupted. Reopen it to continue.");
      return;
    }
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      player.animate([{ opacity: 0.15 }, { opacity: 1 }], { duration: 240 });
    }
    storeImages([shotFrom(player)]);
    if (available === 1) stop();
    else setCount(delay);
  }
  const capture = useEffectEvent(snap);
  const running = count > 0;
  useEffect(() => {
    if (!running || !live) return;
    const deadline = performance.now() + delay * 1000;
    let timer: number;
    function cancel() {
      clearTimeout(timer);
      setCount(0);
    }
    function tick() {
      if (document.hidden) {
        cancel();
        return;
      }
      const left = deadline - performance.now();
      if (left <= 0) {
        capture();
        return;
      }
      const seconds = Math.ceil(left / 1000);
      setCount(seconds);
      timer = window.setTimeout(tick, Math.ceil(left - (seconds - 1) * 1000));
    }
    tick();
    document.addEventListener("visibilitychange", cancel);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", cancel);
    };
  }, [running, current, live, delay]);
  function pick(i: number) {
    select(selected === i ? null : i);
    setError("");
  }
  function cellButton(i: number) {
    const { x, y, w, h } = cell(box, grid, i);
    return (
      <button
        key={i}
        style={{
          left: (x / width) * 100 + "%",
          top: (y / height) * 100 + "%",
          width: (w / width) * 100 + "%",
          height: (h / height) * 100 + "%",
        }}
        aria-label={"Select photo " + (i + 1)}
        aria-pressed={selected === i}
        disabled={busy}
        onClick={() => pick(i)}
      >
        {!pictures.has(i) && Math.min(w, h) > 65 ? i + 1 : null}
      </button>
    );
  }
  const timerOptions = (
    <div className="cut-row interval">
      <span>
        <Timer size={18} />
        Timer
      </span>
      {[0, 3, 5, 10].map((t) => (
        <button
          key={t}
          disabled={running}
          aria-pressed={delay === t}
          onClick={() => setDelay(t)}
        >
          {t ? t + "s" : "Off"}
        </button>
      ))}
    </div>
  );
  return (
    <div className="cut-page">
      <header>
        <nav className="row">
          <button className="back-cut" aria-label="Back to game" onClick={back}>
            <ArrowLeft />
            <span>Back to game</span>
          </button>
          <div className="cut-logo">
            <Camera />
            Salubong <i>studio</i>
          </div>
          <button
            className="to-grid"
            disabled={camera || busy}
            aria-expanded={editing}
            onClick={() => setEditing(!editing)}
          >
            <Grid2x2 />
            {editing ? "Done" : "Layouts"}
          </button>
        </nav>
      </header>
      {camera ? (
        <main className="shoot">
          <div className="pose">
            <span>
              PHOTO {current + 1} / {total}
            </span>
            <h2>
              {running ? poses[current % poses.length] : "Get in position"}
            </h2>
          </div>
          <div
            className="mirror"
            style={{
              aspectRatio: size.w / size.h,
              width: "min(100%, " + (56 * size.w) / size.h + "vh)",
            }}
          >
            <video
              ref={video}
              muted
              playsInline
              style={{ filter: looks[look] }}
            />
            {running && (
              <strong key={count} role="status">
                {count}
              </strong>
            )}
            {!live && <span>Opening camera…</span>}
          </div>
          <div className="cut-row pose-actions">
            {!running && timerOptions}
            <button onClick={stop}>Cancel</button>
            {running ? (
              <button className="cut-main" onClick={() => setCount(0)}>
                Pause timer
              </button>
            ) : (
              <button
                className="cut-main"
                disabled={!live}
                onClick={() => (delay ? setCount(delay) : snap())}
              >
                <Camera />
                {delay
                  ? available === 1
                    ? "Start timer"
                    : "Start " + available + " shots"
                  : "Capture"}
              </button>
            )}
          </div>
        </main>
      ) : (
        <main className={"cut-studio " + (pictures.size ? "review" : "")}>
          <div className="cut-display">
            {showPaper ? (
              <div
                className={isStrip ? "paper" : "paper grid-paper"}
                style={
                  {
                    "--photo-ratio": width / height,
                    "--print-width": width / ppi + "in",
                  } as CSSProperties
                }
              >
                <canvas
                  ref={strip}
                  width={width}
                  height={height}
                  aria-label={isStrip ? "Four-cut photo strip" : "Photo grid"}
                  onClick={(e) => {
                    if (busy || total <= 400) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const x =
                      ((e.clientX - rect.left) * width) / rect.width - box.x;
                    const y =
                      ((e.clientY - rect.top) * height) / rect.height - box.y;
                    if (x >= 0 && x < box.w && y >= 0 && y < box.h)
                      pick(
                        slotAt(
                          grid,
                          Math.floor((y * grid.rows) / box.h) * grid.cols +
                            Math.floor((x * grid.cols) / box.w),
                        ),
                      );
                  }}
                />
                {total <= 400
                  ? Array.from({ length: total }, (_, i) => cellButton(i))
                  : selected !== null && cellButton(selected)}
              </div>
            ) : (
              <Samples color={color} look={look} />
            )}
          </div>
          <section className="cut-tools">
            <div className="cut-kicker">
              <Sparkles size={16} /> FOUR-CUT STUDIO
            </div>
            <h1>
              {complete ? (
                <>
                  Your <i>{isStrip ? "strip" : "grid"}</i>
                </>
              ) : (
                <>
                  Photo <i>booth</i>
                </>
              )}
            </h1>
            <p>
              {selected !== null
                ? (photo ? "Replace photo " : "Fill photo ") +
                  (selected + 1) +
                  " or tap it again to deselect."
                : complete
                  ? "Tap a photo to retake it or choose a new one."
                  : pictures.size
                    ? filled +
                      " of " +
                      total +
                      " photos ready. Add the rest to finish your " +
                      (isStrip ? "strip." : "grid.")
                    : isStrip
                      ? "Four poses, one keepsake. Strike a new pose after each shot."
                      : total +
                        " spaces ready. Use your camera or choose photos."}
            </p>
            {editing && (
              <fieldset className="cut-layout" disabled={busy}>
                <div className="cut-row">
                  <b>Layout</b>
                  <span>
                    {filled} of {total} filled
                  </span>
                </div>
                <LayoutPicker grid={grid} change={changeGrid} />
                <b>Frame</b>
                <div className="frame-gallery">
                  <button
                    aria-pressed={!frame}
                    onClick={() => changeGrid(grid, null)}
                  >
                    <span className="plain-frame" />
                    Plain
                  </button>
                  {frameTemplates.map(({ name, src }) => (
                    <button
                      key={src}
                      aria-label={name + " frame"}
                      aria-pressed={frame?.src === src}
                      onClick={() => chooseFrame(src)}
                    >
                      <img alt="" src={src} />
                      {name}
                    </button>
                  ))}
                </div>
                <div className="cut-row frame-options">
                  {custom && (
                    <button
                      aria-pressed={frame === custom}
                      onClick={() => changeGrid(grid, custom)}
                    >
                      Custom
                    </button>
                  )}
                  <label>
                    Upload frame
                    <input
                      type="file"
                      accept="image/png,image/svg+xml,image/webp"
                      onChange={(e) => upload(e, true)}
                    />
                  </label>
                </div>
                <div className="cut-row templates">
                  <span>{printableFrame?.name ?? "Salubong"}</span>
                  <a
                    href={printableFrame?.src ?? frameTemplates[0].src}
                    download
                  >
                    Editable SVG
                  </a>
                  <button
                    disabled={!printableFrame || saving}
                    onClick={() =>
                      savePhoto(
                        printableFrame!.art,
                        printableFrame!.name + "-template",
                      )
                    }
                  >
                    PNG template
                  </button>
                </div>
                <button
                  className="apply-layout"
                  onClick={() => setEditing(false)}
                >
                  Done
                </button>
              </fieldset>
            )}
            {pictures.size > filled && (
              <p>
                {pictures.size - filled} photos are outside this layout. Expand
                it to include them.
              </p>
            )}
            {total > 400 && (
              <label className="cut-caption">
                Photo number
                <input
                  type="number"
                  min={1}
                  max={total}
                  value={selected === null ? "" : selected + 1}
                  onChange={(e) => {
                    const n = e.target.valueAsNumber;
                    select(
                      Number.isInteger(n) && n >= 1 && n <= total
                        ? n - 1
                        : null,
                    );
                  }}
                />
              </label>
            )}
            {photo && selected !== null && (
              <div className="cut-layout">
                {(["zoom", "x", "y"] as const).map((k) => (
                  <label className="cut-caption" key={k}>
                    {k === "zoom"
                      ? "Zoom"
                      : k === "x"
                        ? "Horizontal"
                        : "Vertical"}
                    <input
                      type="range"
                      min={k === "zoom" ? 1 : -1}
                      max={k === "zoom" ? 3 : 1}
                      step=".01"
                      value={photo.crop[k]}
                      onChange={(e) => {
                        setPictures(
                          new Map(pictures).set(selected, {
                            ...photo,
                            crop: { ...photo.crop, [k]: +e.target.value },
                          }),
                        );
                      }}
                    />
                  </label>
                ))}
                <button
                  disabled={busy}
                  onClick={() => {
                    const next = new Map(pictures);
                    next.delete(selected);
                    setPictures(next);
                    select(null);
                    if (!next.size) setDate("");
                  }}
                >
                  Clear photo
                </button>
              </div>
            )}
            <div className="cut-row swatches">
              <span>{isStrip ? "Strip" : "Grid"} color</span>
              {(Object.keys(colors) as Color[]).map((c) => (
                <button
                  key={c}
                  aria-label={c}
                  aria-pressed={c === color}
                  title={c}
                  onClick={() => setColor(c)}
                  style={{
                    background: colors[c],
                    color: c === "Ink" ? "white" : "#133838",
                  }}
                >
                  {c === color && <Check />}
                </button>
              ))}
            </div>
            <div className="cut-row filters">
              {(Object.keys(looks) as Look[]).map((l) => (
                <button
                  key={l}
                  aria-pressed={look === l}
                  onClick={() => setLook(l)}
                >
                  {l}
                </button>
              ))}
            </div>
            {(filled > 0 || settingsOpen) && !frame && (
              <label className="cut-caption">
                Caption
                <input
                  maxLength={32}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                />
              </label>
            )}
            <PhotoSettings
              size={{ width, height, ppi }}
              resize={resize}
              style={text}
              setStyle={setText}
              framed={!!frame}
              plain={() => changeGrid(grid, null)}
              ink={color === "Ink" ? "#fffdf8" : "#123638"}
              open={settingsOpen}
              setOpen={setSettingsOpen}
            />
            {available > 0 && (
              <>
                {native && timerOptions}
                <div className="cut-row take">
                  {native && (
                    <button
                      className="cut-main"
                      disabled={busy}
                      onClick={() => {
                        setError("");
                        setCamera(true);
                      }}
                    >
                      <Camera />
                      {photo ? "Retake" : "Open camera"}
                    </button>
                  )}
                  <label>
                    <Images />
                    {busy ? "Loading…" : photo ? "Replace" : "Choose photos"}
                    <input
                      type="file"
                      accept="image/*"
                      multiple={selected === null}
                      disabled={busy}
                      onChange={(e) => upload(e)}
                    />
                  </label>
                </div>
                {!native && (
                  <p>
                    Use your phone’s photo picker or open this page over HTTPS
                    for timed shots.
                  </p>
                )}
              </>
            )}
            {filled > 0 && (
              <div className="cut-row take">
                <button
                  className="cut-main"
                  disabled={busy || saving}
                  onClick={() => savePhoto(strip.current!, "Four-cuts-" + date)}
                >
                  <Download />
                  {saving
                    ? "Preparing PNG…"
                    : isStrip
                      ? "Save strip"
                      : "Save grid"}
                </button>
                <button disabled={busy} onClick={() => window.print()}>
                  <Printer />
                  Print
                </button>
              </div>
            )}
            {savedFile && (
              <SavePhoto
                key={savedFile.lastModified}
                file={savedFile}
                close={() => setSavedFile(undefined)}
              />
            )}
            {pictures.size > 0 && (
              <button
                className="reset-strip"
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      "Discard all photos, including those outside the current layout?",
                    )
                  ) {
                    setPictures(new Map());
                    select(null);
                    setDate("");
                    setError("");
                  }
                }}
              >
                <RotateCcw />
                Start over
              </button>
            )}
            {error && <p role="alert">{error}</p>}
          </section>
        </main>
      )}
    </div>
  );
}
