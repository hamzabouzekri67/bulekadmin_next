import { Preferences } from "@capacitor/preferences";

/** صلاحيات بوت الصفحة (super_admin) — web_backend /dash/getPageBotSettings و /dash/savePageBotSettings */
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";
const GET = "/dash/getPageBotSettings";
const SAVE = "/dash/savePageBotSettings";

export type PageBotTopic = "customer" | "promo" | "restaurant" | "driver" | "technical";

export interface PageBotSettings {
  enabled: boolean;
  platforms: { messenger: boolean; instagram: boolean };
  topics: Record<PageBotTopic, boolean>;
  allowLinks: boolean;
  allowPhones: boolean;
  maxRepliesPerHour: number;
  handoffMessage: string;
  extraKnowledge: string;
  updatedAt?: string | null;
  stats?: { bot: number; human: number } | null;
}

type Result<T> = { status: boolean; message?: string; code?: string; result?: T };

async function post<T>(path: string, body: unknown): Promise<Result<T>> {
  if (!API_URL) return { status: false, message: "API endpoint is not configured" };
  const { value: token } = await Preferences.get({ key: "token" });
  try {
    const res = await fetch(API_URL + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body ?? {}),
    });
    return (await res.json()) as Result<T>;
  } catch {
    return { status: false, message: "Erreur de connexion" };
  }
}

export interface HandedOffConversation {
  _id: string;
  platform: "messenger" | "instagram";
  lastText?: string;
  handoffReason?: string;
  handoffAt?: string;
  lastAt?: string;
}

export const listHandoffs = () => post<HandedOffConversation[]>("/dash/listPageBotHandoffs", {});
export const returnToBot = (body: { id: string } | { all: true }) => post<{ modified: number }>("/dash/returnPageBotConversation", body);

export const getPageBotSettings = () => post<PageBotSettings>(GET, {});
export const savePageBotSettings = (s: PageBotSettings) => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { stats, updatedAt, ...body } = s;
  return post<PageBotSettings>(SAVE, body);
};
