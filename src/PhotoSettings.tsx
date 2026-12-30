import { useState, type ChangeEvent } from "react";
import {
  Bold,
  Italic,
  Type,
  Upload,
  ArrowLeftRight,
  ChevronDown,
} from "lucide-react";
import { outputSchema, type OutputSize } from "./layouts";
import { type TextStyle } from "./photoLayout";
import "@fontsource-variable/nunito";

const fonts = new Map([
  ["Georgia, serif", "Classic serif"],
  ['"Outfit Variable", sans-serif', "Outfit"],
  ['"Nunito Variable", sans-serif', "Nunito"],
  ['"Courier New", monospace', "Typewriter"],
  ['"Trebuchet MS", sans-serif', "Sans serif"],
  ["cursive", "Handwriting"],
]);

type Props = {
  open: boolean;
  setOpen: (open: boolean) => void;
  size: OutputSize;
  resize: (size?: OutputSize) => string;
  style: TextStyle;
  setStyle: (style: TextStyle) => void;
  framed: boolean;
  plain: () => void;
  ink: string;
};

function Dimensions({ size, resize }: Pick<Props, "size" | "resize">) {
  const [fields, setFields] = useState({
    width: String(size.width),
    height: String(size.height),
    ppi: String(size.ppi),
  });
  const [error, setError] = useState("");
  function commit(reset = false) {
    const next = outputSchema.safeParse({
      width: Number(fields.width),
      height: Number(fields.height),
      ppi: Number(fields.ppi),
    });
    if (!reset && !next.success) {
      setError(
        "Use whole numbers from 64 to 8192 px per side, up to 16 megapixels, and 72 to 1200 PPI.",
      );
      return;
    }
    const issue = resize(reset ? undefined : next.data);
    setError(issue);
    if (reset && !issue)
      setFields({
        width: String(size.width),
        height: String(size.height),
        ppi: String(size.ppi),
      });
  }
  return (
    <div className="print-settings">
      <div className="size-label">
        <b>Output size</b>
        <span>
          {+(size.width / size.ppi).toFixed(2)} ×{" "}
          {+(size.height / size.ppi).toFixed(2)} in
        </span>
      </div>
      <div className="pixel-inputs">
        {(["width", "height", "ppi"] as const).map((key) => (
          <label key={key}>
            {key === "ppi"
              ? "Print PPI"
              : key === "width"
                ? "Width (px)"
                : "Height (px)"}
            <input
              type="number"
              min={key === "ppi" ? 72 : 64}
              max={key === "ppi" ? 1200 : 8192}
              value={fields[key]}
              onChange={(e) => setFields({ ...fields, [key]: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") commit();
              }}
            />
          </label>
        ))}
        <button
          aria-label="Swap width and height"
          onClick={() =>
            setFields({ ...fields, width: fields.height, height: fields.width })
          }
        >
          <ArrowLeftRight />
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="cut-row">
        <button onClick={() => commit(true)}>Reset size</button>
        <button className="apply-layout" onClick={() => commit()}>
          Apply size
        </button>
      </div>
    </div>
  );
}

export function PhotoSettings({
  open,
  setOpen,
  size,
  resize,
  style,
  setStyle,
  framed,
  plain,
  ink,
}: Props) {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setLoading(true);
    setError("");
    try {
      const family = "BoothFont" + fonts.size;
      const face = await new FontFace(family, await file.arrayBuffer()).load();
      document.fonts.add(face);
      fonts.set(family, file.name);
      setStyle({ ...style, family, italic: false, bold: false });
    } catch {
      setError(
        "Unable to load the font. Choose a valid TTF, OTF, WOFF or WOFF2 file.",
      );
    } finally {
      setLoading(false);
    }
  }
  return (
    <details
      className="photo-settings"
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        <Type size={18} />
        Fonts &amp; size{" "}
        <span>
          {size.width} × {size.height} px
        </span>
        <ChevronDown size={18} />
      </summary>
      <div className="cut-layout">
        {framed ? (
          <>
            <p>
              This frame includes its own lettering. Choose Plain to edit the
              caption font.
            </p>
            <button onClick={plain}>Use plain frame</button>
          </>
        ) : (
          <>
            <fieldset disabled={loading} className="type-settings">
              <label>
                Font
                <select
                  aria-label="Font"
                  value={style.family}
                  style={{ fontFamily: style.family }}
                  onChange={(e) =>
                    setStyle({ ...style, family: e.target.value })
                  }
                >
                  {[...fonts].map(([value, name]) => (
                    <option key={value} value={value}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="cut-row">
                <button
                  aria-label="Bold"
                  aria-pressed={style.bold}
                  onClick={() => setStyle({ ...style, bold: !style.bold })}
                >
                  <Bold />
                </button>
                <button
                  aria-label="Italic"
                  aria-pressed={style.italic}
                  onClick={() => setStyle({ ...style, italic: !style.italic })}
                >
                  <Italic />
                </button>
                <input
                  type="color"
                  aria-label="Text color"
                  value={style.color ?? ink}
                  onChange={(e) =>
                    setStyle({ ...style, color: e.target.value })
                  }
                />
                <label className="upload-font">
                  <Upload size={16} />
                  {loading ? "Loading…" : "Upload font"}
                  <input
                    type="file"
                    accept=".ttf,.otf,.woff,.woff2"
                    onChange={upload}
                  />
                </label>
              </div>
              {error && <p role="alert">{error}</p>}
              <label className="text-scale">
                Font size
                <input
                  type="range"
                  min="40"
                  max="180"
                  step="5"
                  value={style.size}
                  onChange={(e) =>
                    setStyle({ ...style, size: +e.target.value })
                  }
                />
                <span>{style.size}%</span>
              </label>
              <div className="cut-row">
                <label className="show-date">
                  <input
                    type="checkbox"
                    checked={style.showDate}
                    onChange={(e) =>
                      setStyle({ ...style, showDate: e.target.checked })
                    }
                  />
                  Show date
                </label>
                <button
                  onClick={() => setStyle({ ...style, color: undefined })}
                >
                  Auto color
                </button>
              </div>
            </fieldset>
          </>
        )}
        <Dimensions
          key={size.width + "-" + size.height + "-" + size.ppi}
          size={size}
          resize={resize}
        />
      </div>
    </details>
  );
}
