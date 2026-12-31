import { useEffect, useState, type RefObject } from "react";
export function surface(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext("2d")!;
}
export async function readImage(source: File | string) {
  const img = new Image();
  const url = typeof source === "string" ? source : URL.createObjectURL(source);
  try {
    img.src = url;
    await img.decode();
    return img;
  } finally {
    if (typeof source !== "string") URL.revokeObjectURL(url);
  }
}

export function canvasFile(
  canvas: HTMLCanvasElement,
  name: string,
): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob)
        return reject(
          new Error("Could not create the PNG. Try a smaller photo size."),
        );
      resolve(new File([blob], name + ".png", { type: "image/png" }));
    }, "image/png");
  });
}

export function canShareFile(file: File) {
  try {
    return !!navigator.share && !!navigator.canShare?.({ files: [file] });
  } catch {
    return false;
  }
}

export function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.download = file.name;
  link.href = url;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    // Give Safari time to consume the URL before releasing it.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}

// Bound decoded camera and upload sizes to what the output can use.
export function shotFrom(image: HTMLImageElement | HTMLVideoElement) {
  const video = image instanceof HTMLVideoElement;
  const w = video ? image.videoWidth : image.naturalWidth,
    h = video ? image.videoHeight : image.naturalHeight;
  const ratio = Math.min(1, 1500 / Math.max(w, h));
  const ctx = surface(
    Math.max(1, Math.round(w * ratio)),
    Math.max(1, Math.round(h * ratio)),
  );
  if (video) {
    ctx.translate(ctx.canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(image, 0, 0, ctx.canvas.width, ctx.canvas.height);
  return { image: ctx.canvas, crop: { zoom: 1, x: 0, y: 0 } };
}

export function useCamera(
  camera: boolean,
  video: RefObject<HTMLVideoElement | null>,
  setCamera: (v: boolean) => void,
  setError: (msg: string) => void,
) {
  const [live, setLive] = useState(false);
  useEffect(() => {
    setLive(false);
    if (!camera) return;
    let active = true,
      stream: MediaStream | undefined;
    const player = video.current!;
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        player.srcObject = stream;
        await player.play();
        if (active) setLive(true);
      } catch {
        if (active) {
          setCamera(false);
          setError(
            "Camera unavailable. Allow camera access or choose a photo from your device.",
          );
        }
      }
    }
    void start();
    return () => {
      active = false;
      stream?.getTracks().forEach((t) => t.stop());
      player.srcObject = null;
    };
  }, [camera]);
  return live;
}
