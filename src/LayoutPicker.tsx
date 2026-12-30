import { useState, type ChangeEvent } from "react";
import { Download, Upload, Trash2, Undo2, Save } from "lucide-react";
import {
  presets,
  combine,
  layoutSchema,
  samePattern,
  photoCount,
  spanAt,
  type Grid,
  type NamedLayout,
} from "./layouts";
const storageKey = "salubong.layouts.v1";
function savedLayouts(): NamedLayout[] {
  try {
    return layoutSchema
      .array()
      .parse(JSON.parse(localStorage.getItem(storageKey) ?? "[]"));
  } catch {
    return [];
  }
}
function Diagram({ grid }: { grid: Grid }) {
  const total = photoCount(grid);
  if (total > 144)
    return (
      <span>
        {grid.cols} × {grid.rows}
      </span>
    );
  return (
    <svg aria-hidden="true" viewBox="0 0 54 60">
      {Array.from({ length: total }, (_, i) => {
        const [x, y, w, h] = spanAt(grid, i);
        return (
          <rect
            key={i}
            x={(54 * x) / grid.cols}
            y={(60 * y) / grid.rows}
            width={(54 * w) / grid.cols}
            height={(60 * h) / grid.rows}
            fill="currentColor"
            stroke="var(--tile)"
            strokeWidth="2.5"
            rx={3}
          />
        );
      })}
    </svg>
  );
}
function Builder({
  grid,
  change,
}: {
  grid: Grid;
  change: (grid: Grid) => void;
}) {
  const [first, start] = useState<number | null>(null);
  const [history, setHistory] = useState<Grid[]>([]);
  const cells = grid.rows * grid.cols;
  const [end, setEnd] = useState(0);
  function commit(last: number) {
    if (first === null) {
      start(last);
      return;
    }
    setHistory([...history, grid]);
    change(combine(grid, first, last));
    start(null);
  }
  return (
    <div className="layout-builder">
      <p>
        Tap opposite corners to make one large photo. Tap the same cell twice to
        split a merged area.
      </p>
      {cells <= 144 ? (
        <div
          className="merge-board"
          style={{
            gridTemplateColumns: "repeat(" + grid.cols + ",1fr)",
            gridTemplateRows: "repeat(" + grid.rows + ",1fr)",
          }}
        >
          {Array.from({ length: cells }, (_, i) => {
            const x = i % grid.cols,
              y = Math.floor(i / grid.cols);
            return (
              <button
                key={i}
                aria-label={"Cell " + (i + 1)}
                aria-pressed={first === i}
                onClick={() => commit(i)}
                style={{ gridColumn: x + 1, gridRow: y + 1 }}
              >
                {i + 1}
              </button>
            );
          })}
          {grid.merges?.map(([x, y, w, h]) => (
            <i
              key={x + "-" + y}
              style={{
                gridColumn: x + 1 + " / span " + w,
                gridRow: y + 1 + " / span " + h,
              }}
            />
          ))}
        </div>
      ) : (
        <div className="grid-fields">
          {["First cell", "Last cell"].map((label, i) => (
            <label key={label}>
              {label}
              <input
                type="number"
                min="1"
                max={cells}
                defaultValue={1}
                onChange={(e) =>
                  (i ? setEnd : start)(e.target.valueAsNumber - 1)
                }
              />
            </label>
          ))}
          <button
            disabled={
              ![first ?? 0, end].every(
                (x) => Number.isInteger(x) && x >= 0 && x < cells,
              )
            }
            onClick={() => {
              setHistory([...history, grid]);
              change(combine(grid, first ?? 0, end));
            }}
          >
            Apply
          </button>
        </div>
      )}
      <div className="cut-row">
        <button
          disabled={!history.length}
          onClick={() => {
            change(history.at(-1)!);
            setHistory(history.slice(0, -1));
            start(null);
          }}
        >
          <Undo2 size={15} />
          Undo
        </button>
        <button
          disabled={!grid.merges?.length}
          onClick={() => {
            setHistory([...history, grid]);
            change({ ...grid, merges: [] });
            start(null);
          }}
        >
          Split all
        </button>
      </div>
    </div>
  );
}

export function LayoutPicker({
  grid,
  change,
}: {
  grid: Grid;
  change: (grid: Grid, frame?: null) => void;
}) {
  const [range, setRange] = useState("All");
  const choices = presets.filter(({ grid }) => {
    const count = photoCount(grid);
    return (
      range === "All" ||
      (range === "1–3"
        ? count <= 3
        : range === "4"
          ? count === 4
          : range === "5–6"
            ? count === 5 || count === 6
            : count >= 7)
    );
  });
  const [saved, setSaved] = useState(savedLayouts);
  const [name, setName] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState(false);
  const [version, setVersion] = useState(0);
  function apply(next: Grid, plain = false) {
    setVersion((x) => x + 1);
    setNotice("");
    change(next, plain ? null : undefined);
  }
  function persist(next: NamedLayout[]) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setSaved(next);
      return true;
    } catch {
      setNotice("Browser storage unavailable. Export a layout file instead.");
      return false;
    }
  }
  function save(entry: NamedLayout) {
    const prior = saved.findIndex((s) => s.name === entry.name);
    if (
      prior >= 0 &&
      !confirm("Replace the saved layout “" + entry.name + "”?")
    )
      return;
    if (
      persist(
        prior < 0
          ? [...saved, entry]
          : saved.map((s, i) => (i === prior ? entry : s)),
      )
    )
      setNotice("Saved “" + entry.name + "” on this device.");
  }
  function exportFile() {
    const link = document.createElement("a");
    const entry = { name: name.trim() || "My layout", grid };
    link.download = entry.name + ".json";
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(entry, null, 2)], { type: "application/json" }),
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  async function importFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const entry = layoutSchema.parse(JSON.parse(await file.text()));
      apply(entry.grid, true);
      setName(entry.name);
      setEditing(true);
      setNotice(
        "Imported “" + entry.name + "”. Save to keep it on this device.",
      );
    } catch {
      setNotice("Choose a valid JSON layout exported by this booth.");
    }
  }
  return (
    <>
      <div
        className="cut-row template-filter"
        role="group"
        aria-label="Filter by photo count"
      >
        <span>Photos</span>
        {["All", "1–3", "4", "5–6", "7+"].map((key) => (
          <button
            key={key}
            aria-pressed={range === key}
            onClick={() => setRange(key)}
          >
            {key}
          </button>
        ))}
      </div>
      <div className="layout-catalog" key={range}>
        {choices.map(({ name, grid: g }) => (
          <button
            key={name}
            title={photoCount(g) + " photos"}
            aria-label={name}
            aria-pressed={samePattern(grid, g)}
            onClick={() => {
              setName("");
              apply(
                { ...g, gap: grid.gap, output: grid.output },
                name === "Strip",
              );
            }}
          >
            <Diagram grid={g} />
            <small aria-hidden="true">{photoCount(g)}</small>
            {name}
          </button>
        ))}
      </div>
      {saved.length > 0 && (
        <div className="saved-layouts">
          <b>My layouts</b>
          {saved.map((entry) => (
            <div className="cut-row" key={entry.name}>
              <button
                aria-pressed={
                  samePattern(grid, entry.grid) && grid.gap === entry.grid.gap
                }
                onClick={() => {
                  apply(entry.grid);
                  setName(entry.name);
                }}
              >
                <Diagram grid={entry.grid} />
                {entry.name}
              </button>
              <button
                aria-label={"Delete " + entry.name}
                onClick={() => {
                  if (
                    confirm("Delete “" + entry.name + "” from this device?") &&
                    persist(saved.filter((s) => s !== entry))
                  )
                    setNotice("");
                }}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="grid-fields">
        {(["cols", "rows"] as const).map((k) => (
          <label key={k}>
            {k === "cols" ? "Columns" : "Rows"}
            <input
              key={grid[k]}
              type="number"
              min={1}
              defaultValue={grid[k]}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              onBlur={(e) => {
                const n = e.target.valueAsNumber;
                e.target.value = String(grid[k]);
                if (n !== grid[k]) apply({ ...grid, [k]: n, merges: [] });
              }}
            />
          </label>
        ))}
        <label>
          Spacing
          <input
            type="range"
            min="0"
            max="48"
            value={grid.gap}
            onChange={(e) => change({ ...grid, gap: +e.target.value })}
          />
        </label>
      </div>
      <div className="cut-row layout-actions">
        <button aria-expanded={editing} onClick={() => setEditing(!editing)}>
          {editing ? "Close builder" : "Create layout"}
        </button>
        <label>
          <Upload />
          Import
          <input
            type="file"
            accept=".json,application/json"
            aria-label="Import layout"
            onChange={importFile}
          />
        </label>
      </div>
      {editing && (
        <>
          <Builder
            key={version + "-" + grid.cols + "-" + grid.rows}
            grid={grid}
            change={change}
          />
          <label className="layout-name">
            Layout name
            <input
              placeholder="Family favorites"
              value={name}
              maxLength={36}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <div className="cut-row">
            <button
              disabled={!name.trim()}
              onClick={() => save({ name: name.trim(), grid })}
            >
              <Save />
              Save layout
            </button>
            <button onClick={exportFile}>
              <Download />
              Export
            </button>
          </div>
        </>
      )}
      {notice && <p role="status">{notice}</p>}
    </>
  );
}
