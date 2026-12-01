/**
 * أصوات تنبيه مخصّصة لبوابة المحل — تُحفظ في متصفح هذا الجهاز فقط (localStorage، data URL).
 *  order: طلبية جديدة (يتكرر حتى تُفتح) — sd: أحداث طلب السائق (مرة واحدة)
 */
export type SoundKind = "order" | "sd";
export const MAX_SOUND_BYTES = 1_500_000; // ~1.5 MB (حد localStorage حوالي 5 MB)

const key = (k: SoundKind) => `shopSound:${k}`;
const volKey = (k: SoundKind) => `shopSoundVol:${k}`;

export const sounds = {
  get(k: SoundKind): { url: string; name: string } | null {
    try {
      const raw = localStorage.getItem(key(k));
      return raw ? (JSON.parse(raw) as { url: string; name: string }) : null;
    } catch {
      return null;
    }
  },
  set(k: SoundKind, url: string, name: string): boolean {
    try {
      localStorage.setItem(key(k), JSON.stringify({ url, name }));
      return true;
    } catch {
      return false; // المساحة ممتلئة
    }
  },
  clear(k: SoundKind) {
    try {
      localStorage.removeItem(key(k));
    } catch {
      /* لا شيء */
    }
  },
  volume(k: SoundKind): number {
    try {
      const v = Number(localStorage.getItem(volKey(k)));
      return Number.isFinite(v) && v > 0 && v <= 1 ? v : 1;
    } catch {
      return 1;
    }
  },
  setVolume(k: SoundKind, v: number) {
    try {
      localStorage.setItem(volKey(k), String(Math.min(1, Math.max(0.05, v))));
    } catch {
      /* لا شيء */
    }
  },
};

/** ملف → data URL (يرفض غير الصوت والكبير) */
export function readSoundFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("audio/")) return reject(new Error("NOT_AUDIO"));
    if (file.size > MAX_SOUND_BYTES) return reject(new Error("TOO_BIG"));
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(new Error("READ_FAILED"));
    fr.readAsDataURL(file);
  });
}
