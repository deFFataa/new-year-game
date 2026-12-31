import { type Grid, spanAt, photoCount } from "./layouts";
import { surface, readImage, shotFrom } from "./capture";
export const frameTemplates = [
  { name: "Salubong", src: "/salubong-template.svg" },
  { name: "Film", src: "/film-template.svg" },
  { name: "Bloom", src: "/bloom-template.svg" },
  { name: "Hearts", src: "/hearts-template.svg" },
  { name: "Birthday", src: "/party-template.svg" },
];
const width = 1200,
  height = 1500;
export type Frame = {
  name: string;
  src?: string;
  art: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  h: number;
};
export async function loadFrame(source: File | string): Promise<Frame> {
  const img = await readImage(source);
  const ctx = surface(width, height);
  ctx.drawImage(img, 0, 0, width, height);
  // Fit the photo to the transparent opening so the footer doesn't crop faces.
  const pixels = ctx.getImageData(0, 0, width, height).data;
  let x = width,
    y = height,
    right = 0,
    bottom = 0,
    visible = 0,
    opening = 0;
  for (let i = 0; i < width * height; i++) {
    if (pixels[i * 4 + 3] === 255) {
      visible++;
      continue;
    }
    const col = i % width,
      row = Math.floor(i / width);
    if (pixels[i * 4 + 3] < 128) opening++;
    x = Math.min(x, col);
    y = Math.min(y, row);
    right = Math.max(right, col);
    bottom = Math.max(bottom, row);
  }
  if (
    opening < width * height * 0.05 ||
    (!visible && opening === width * height)
  )
    throw Error(
      "Use a frame with a transparent photo opening and a visible border.",
    );
  return {
    name:
      typeof source === "string"
        ? (frameTemplates.find((t) => t.src === source)?.name ?? source)
        : source.name,
    src: typeof source === "string" ? source : undefined,
    art: ctx.canvas,
    x,
    y,
    w: right - x + 1,
    h: bottom - y + 1,
  };
}

export type Pictures = Map<number, ReturnType<typeof shotFrom>>;
type Box = Pick<Frame, "x" | "y" | "w" | "h">;
export function cell(box: Box, grid: Grid, index: number): Box {
  return bounds(box, grid, spanAt(grid, index));
}
function bounds(box: Box, grid: Grid, [col, row, cols, rows]: number[]) {
  const gap = Math.min(
    grid.gap,
    Math.floor(box.w / grid.cols / 2),
    Math.floor(box.h / grid.rows / 2),
  );
  const stepX = (box.w + gap) / grid.cols,
    stepY = (box.h + gap) / grid.rows;
  const x = Math.round(col * stepX),
    y = Math.round(row * stepY);
  return {
    x: box.x + x,
    y: box.y + y,
    w: Math.round((col + cols) * stepX) - gap - x,
    h: Math.round((row + rows) * stepY) - gap - y,
  };
}

export type TextStyle = {
  family: string;
  bold: boolean;
  italic: boolean;
  size: number;
  color?: string;
  showDate: boolean;
};
export const classicText: TextStyle = {
  family: "Georgia, serif",
  bold: true,
  italic: true,
  size: 100,
  showDate: true,
};

export function layout(grid: Grid, frame?: Frame) {
  const strip = true;
  const output = grid.output ?? {width:900,height:2700,ppi:450};
  const w = output.width,
    h = output.height;
  // Scale the margins together so changing orientation does not stretch photos.
  const scale = Math.min(w / 900, h / 2700);
  const margin = Math.round(33 * scale);
  const box = frame
    ? {
        x: Math.round((frame.x * w) / width),
        y: Math.round((frame.y * h) / height),
        w: Math.round((frame.w * w) / width),
        h: Math.round((frame.h * h) / height),
      }
    : {
        x: margin,
        y: margin,
        w: w - 2 * margin,
        h: h - margin - Math.round(299 * scale),
      };
  return { strip, box, ...output, scale, total: photoCount(grid) };
}

export function renderLayout(
  canvas: HTMLCanvasElement,
  grid: Grid,
  frame: Frame | undefined,
  pictures: Pictures,
  paper: string,
  ink: string,
  filter: string,
  caption: string,
  date: string,
  text: TextStyle = classicText,
) {
  const {
    box,
    total,
    width,
    height,
    scale: paperScale,
  } = layout(grid, frame);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#d8ebe7";
  ctx.fillRect(box.x, box.y, box.w, box.h);
  // Draw grid lines independently so empty grids do not need one canvas per cell.
  ctx.fillStyle = paper;
  const regular = { ...grid, merges: undefined };
  for (let i = 1; i < grid.cols; i++) {
    const prev = cell(box, regular, i - 1),
      next = cell(box, regular, i);
    ctx.fillRect(prev.x + prev.w, box.y, next.x - prev.x - prev.w, box.h);
  }
  for (let i = 1; i < grid.rows; i++) {
    const prev = cell(box, regular, (i - 1) * grid.cols),
      next = cell(box, regular, i * grid.cols);
    ctx.fillRect(box.x, prev.y + prev.h, box.w, next.y - prev.y - prev.h);
  }
  ctx.fillStyle = "#d8ebe7";
  for (const merge of grid.merges ?? []) {
    const { x, y, w, h } = bounds(box, grid, merge);
    ctx.fillRect(x, y, w, h);
  }
  for (const [i, { image, crop }] of pictures) {
    if (i >= total) continue;
    const { x, y, w, h } = cell(box, grid, i);
    const scale = Math.max(w / image.width, h / image.height) * crop.zoom;
    const sw = w / scale,
      sh = h / scale;
    ctx.save();
    ctx.filter = filter;
    ctx.drawImage(
      image,
      ((image.width - sw) * (1 - crop.x)) / 2,
      ((image.height - sh) * (1 - crop.y)) / 2,
      sw,
      sh,
      x,
      y,
      w,
      h,
    );
    ctx.restore();
    // Older mobile browsers do not implement canvas filters.
    if (
      !("filter" in CanvasRenderingContext2D.prototype) &&
      filter !== "none"
    ) {
      const pixels = ctx.getImageData(x, y, w, h),
        data = pixels.data;
      for (let j = 0; j < data.length; j += 4) {
        const r = data[j],
          g = data[j + 1],
          b = data[j + 2],
          gray = 0.213 * r + 0.715 * g + 0.072 * b;
        if (filter.startsWith("grayscale"))
          data[j] = data[j + 1] = data[j + 2] = (gray - 128) * 1.12 + 128;
        else if (filter.startsWith("sepia")) {
          data[j] = r * 1.07 + 9;
          data[j + 1] = g * 1.03;
          data[j + 2] = b * 0.91;
        } else
          for (let n = 0; n < 3; n++) data[j + n] = data[j + n] * 0.94 + 16;
      }
      ctx.putImageData(pixels, x, y);
    }
  }

  if (frame) {
    if (frameTemplates.some((template) => template.src === frame.src)) {
      // Built-in frames have solid side borders and lettering in the top/footer
      // bands. Scale each band uniformly so strips don't squeeze the typography.
      const art = frame.art;
      const drawBand = (sourceY: number, sourceHeight: number, y: number, h: number) => {
        const scale = Math.min(width / art.width, h / sourceHeight);
        const bandWidth = art.width * scale;
        const bandHeight = sourceHeight * scale;
        // Extend the solid background into any space around the fitted band.
        ctx.drawImage(art, 0, sourceY, 1, 1, 0, y, width, h);
        ctx.drawImage(
          art, 0, sourceY, art.width, sourceHeight,
          (width - bandWidth) / 2, y + (h - bandHeight) / 2,
          bandWidth, bandHeight,
        );
      };
      ctx.drawImage(art, 0, frame.y, frame.x, frame.h,
        0, box.y, box.x, box.h);
      ctx.drawImage(art, frame.x + frame.w, frame.y,
        art.width - frame.x - frame.w, frame.h,
        box.x + box.w, box.y, width - box.x - box.w, box.h);
      drawBand(0, frame.y, 0, box.y);
      drawBand(frame.y + frame.h, art.height - frame.y - frame.h,
        box.y + box.h, height - box.y - box.h);
    } else {
      ctx.drawImage(frame.art, 0, 0, width, height);
    }
    return;
  }
  ctx.fillStyle = text.color ?? ink;
  ctx.textAlign = "center";
  const footerTop = box.y + box.h,
    footerHeight = height - footerTop;
  const showDate = text.showDate && date;
  const maxWidth = width - 98 * paperScale;
  ctx.font =
    (text.italic ? "italic " : "") +
    (text.bold ? "bold " : "") +
    (94 * paperScale * text.size) / 100 +
    "px " +
    text.family;
  if (caption.trim()) {
    // Center by actual ink bounds, including fonts with unusually tall ascenders.
    const m = ctx.measureText(caption);
    const textHeight = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    const fit = Math.min(
      1,
      maxWidth / Math.max(1, m.width),
      ((showDate ? 0.54 : 0.78) * footerHeight) / Math.max(1, textHeight),
    );
    ctx.save();
    ctx.translate(
      width / 2,
      footerTop + footerHeight * (showDate ? 0.38 : 0.5),
    );
    ctx.scale(fit, fit);
    ctx.fillText(
      caption,
      0,
      (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2,
    );
    ctx.restore();
  }
  if (showDate) {
    ctx.font = "bold " + 42 * paperScale + "px monospace";
    ctx.textBaseline = "middle";
    ctx.fillText(
      "✦   " + date + "   ✦",
      width / 2,
      footerTop + footerHeight * (caption.trim() ? 0.79 : 0.5),
      maxWidth,
    );
    ctx.textBaseline = "alphabetic";
  }
}
