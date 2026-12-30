import { z } from "zod";
export const modes = [
  "Object memory",
  "What’s missing?",
  "Color sequence",
  "Number memory",
  "Position memory",
  "Family photo",
] as const;
export const levels = ["Easy", "Normal", "Hard", "Expert", "Impossible"];
export const seconds = [15, 15, 10, 8, 5];
export const symbols = ["🔴", "🔷", "⭐", "💚", "🟪", "🔺"];
export const avatars = [
  "🐯",
  "🐼",
  "🐸",
  "🦊",
  "🐵",
  "🐶",
  "🐱",
  "🐲",
  "🦁",
  "🐰",
  "🐷",
  "🐨",
  "🦄",
  "🐙",
  "🐥",
  "😎",
];
const int = (max: number, min = 1) => z.number().int().min(min).max(max);
const label = z.string().trim().min(1).max(140);
const photo = z.object({
  src: z
    .string()
    .max(800000)
    .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/),
  questions: z
    .array(
      z.object({
        prompt: label,
        options: z
          .array(label)
          .length(4)
          .refine((a) => new Set(a).size === 4),
        correct: int(3, 0),
      }),
    )
    .min(1)
    .max(10),
});
const memory = z
  .object({
    rounds: int(30),
    questions: int(10),
    modes: z.array(z.enum(modes)).min(1).max(6),
    random: z.boolean(),
    level: int(4, 0),
    progressive: z.boolean(),
    study: int(120, 0),
    answer: int(120),
    speed: z.boolean(),
    double: z.boolean(),
    auto: z.boolean(),
    photos: z.array(photo).max(6),
  })
  .refine((c) => !c.modes.includes(modes[5]) || c.photos.length > 0);
export type Memory = z.infer<typeof memory>;
export const defaults: Memory = {
  rounds: 3,
  questions: 2,
  modes: [modes[0]],
  random: false,
  level: 1,
  progressive: false,
  study: 0,
  answer: 15,
  speed: true,
  double: true,
  auto: true,
  photos: [],
};
const money = z
  .number()
  .min(0.01)
  .max(1e8)
  .refine((n) => Number(n.toFixed(2)) === n);
const deal = z
  .object({
    prizes: z.array(money).max(26),
    schedule: z.array(int(24)).min(2).max(24),
    currency: z.enum(["PHP", "USD", "EUR", "JPY", "GBP"]),
    cap: money,
    cash: z.boolean(),
    rates: z.array(z.number().min(0.01).max(2)).length(3),
    contestant: z.string().max(64),
    vote: z.boolean(),
    swap: z.boolean(),
    whatIf: z.boolean(),
    manual: z.boolean(),
    animate: z.boolean(),
  })
  .refine(
    (c) =>
      [16, 26].includes(c.prizes.length) &&
      new Set(c.prizes).size === c.prizes.length &&
      Math.max(...c.prizes) <= c.cap &&
      c.schedule.reduce((a, b) => a + b, 0) === c.prizes.length - 2,
  );
export type Deal = z.infer<typeof deal>;
export const format = (classic = false) =>
  classic
    ? {
        prizes: [
          0.01, 1, 2, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 125, 150, 175,
          200, 250, 300, 400, 500, 600, 750, 1000, 1500, 2000,
        ],
        schedule: [6, 5, 4, 3, 2, 1, 1, 1, 1],
      }
    : {
        prizes: [
          0.01, 1, 5, 10, 20, 30, 50, 100, 150, 200, 300, 500, 750, 1000, 1500,
          2000,
        ],
        schedule: [4, 3, 3, 2, 1, 1],
      };
export const brief: Deal = {
  ...format(),
  currency: "PHP",
  cap: 2000,
  cash: false,
  rates: [0.4, 0.65, 0.95],
  contestant: "",
  vote: true,
  swap: true,
  whatIf: true,
  manual: false,
  animate: true,
};
const id = z.string().min(1).max(64);
export const join = z.object({
  role: z.enum(["host", "tv", "player"]),
  code: z.string().regex(/^([A-Z0-9]{5})?$/),
  token: id.optional(),
  name: z.string().trim().min(1).max(18).optional(),
  avatar: z.enum(avatars).optional(),
});
export type Join = z.infer<typeof join>;
export const action = z.discriminatedUnion("type", [
  z.object({
    type: z.enum([
      "demo",
      "pause",
      "restart",
      "end",
      "next",
      "keep",
      "swap",
      "reject",
      "simulate",
      "reset",
    ]),
  }),
  z.object({ type: z.literal("memory"), config: memory }),
  z.object({ type: z.literal("case"), config: deal }),
  z.object({ type: z.literal("answer"), value: z.array(label).min(1).max(25) }),
  z.object({ type: z.literal("pick"), index: int(25, 0) }),
  z.object({ type: z.literal("vote"), yes: z.boolean() }),
  z.object({ type: z.enum(["offer", "accept"]), amount: money }),
  z.object({ type: z.literal("remove"), id }),
  z.object({ type: z.literal("score"), id, points: int(1e7, 0) }),
  z.object({
    type: z.literal("audio"),
    sound: z.boolean(),
    volume: int(100, 0),
  }),
]);
export type Action = z.infer<typeof action>;
export type Player = {
  id: string;
  name: string;
  avatar: string;
  online: boolean;
  score: number;
  demo: boolean;
};
export type Result = {
  id: string;
  game: "memory" | "case";
  winner: string;
  value: number;
  currency: string;
  cash: boolean;
};
export type Role = Join["role"];
export type View = import("./engine").Snapshot;
export interface ClientEvents {
  join: (j: Join) => void;
  act: (a: Action, turn: number) => void;
}
export interface ServerEvents {
  welcome: (code: string, token: string, origin: string) => void;
  state: (s: View) => void;
  problem: (message: string, join?: boolean) => void;
}
