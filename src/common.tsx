import { useEffect, useRef, type ReactNode } from "react";
import { X, Copy, Check } from "lucide-react";
import { useState } from "react";
import { warn } from "./store";
export const money = (n: number, currency: string) =>
  new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(n);
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="stack">
        <div className="row justify-between">
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function CopyText({ value, label }: { value: string; label?: string }) {
  const [ok, set] = useState(false);
  return (
    <button
      aria-label={label || "Copy room code"}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          set(true);
          setTimeout(() => set(false), 1800);
        } catch {
          window.prompt("Copy this text", value);
        }
      }}
    >
      {ok ? <Check /> : <Copy />}
      {label && (ok ? "Copied!" : label)}
    </button>
  );
}
export function NumberField({
  name,
  n,
  set,
  min = 1,
  max = 120,
}: {
  name: string;
  n: number;
  set: (v: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <label>
      {name}
      <input
        type="number"
        min={min}
        max={max}
        value={Number.isNaN(n) ? "" : n}
        onChange={(e) => set(e.target.valueAsNumber)}
      />
    </label>
  );
}
export function Toggle({
  name,
  on,
  set,
}: {
  name: string;
  on: boolean;
  set: (v: boolean) => void;
}) {
  return (
    <label className="row justify-between">
      {name}
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => set(e.target.checked)}
      />
    </label>
  );
}
export function musicError() {
  warn("This browser could not play the selected file.");
}
