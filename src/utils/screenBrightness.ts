import { registerPlugin } from "@capacitor/core";

export interface ScreenBrightnessPlugin {
  /** 0–1 overrides this window's brightness; -1 restores the system setting. */
  set(options: { value: number }): Promise<void>;
}

const ScreenBrightness = registerPlugin<ScreenBrightnessPlugin>("ScreenBrightness");

export default ScreenBrightness;
