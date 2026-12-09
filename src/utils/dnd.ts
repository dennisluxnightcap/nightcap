import { registerPlugin } from "@capacitor/core";

export interface DoNotDisturbPlugin {
  status(): Promise<{ access: boolean; dndOn: boolean }>;
  openAccessSettings(): Promise<void>;
  /** Turns DND on; it stays on until the user switches it off themselves. */
  enable(): Promise<{ result: "enabled" | "no-access" | "already-on" }>;
}

const DoNotDisturb = registerPlugin<DoNotDisturbPlugin>("DoNotDisturb");
export default DoNotDisturb;

/* ---- the user's opt-in choice, remembered on device ---- */

export type DndPref = "on" | "off";
const PREF_KEY = "nightcapDndPref_v1";

export function getDndPref(): DndPref | null {
  try {
    const v = localStorage.getItem(PREF_KEY);
    return v === "on" || v === "off" ? v : null;
  } catch {
    return null;
  }
}

export function setDndPref(pref: DndPref): void {
  try {
    localStorage.setItem(PREF_KEY, pref);
  } catch {
    /* ignore */
  }
}
