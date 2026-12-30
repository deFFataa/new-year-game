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

export function download(canvas: HTMLCanvasElement, name: string) {
  const link = document.createElement("a");
  link.download = name + ".png";
  link.href = canvas.toDataURL("image/png");
  link.click();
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
