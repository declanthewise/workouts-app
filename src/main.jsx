import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import SkillTree from "./App";

// Launched from the iOS home screen with the black-translucent status bar,
// iOS 26 reports a viewport short by the status bar's height, so fixed layers
// sized to it stop ~60pt above the bottom of the screen. There the app owns
// the whole screen, so size them (FULL_SCREEN in theme.js) to the screen
// itself. Skipped when the window is narrower than the screen (iPad split
// view), where the screen size isn't the window's.
if (navigator.standalone === true) {
  const fitScreen = () => {
    const { width: w, height: h } = window.screen;
    const portrait = window.innerHeight >= window.innerWidth;
    const screenW = portrait ? Math.min(w, h) : Math.max(w, h);
    const screenH = portrait ? Math.max(w, h) : Math.min(w, h);
    const root = document.documentElement.style;
    if (Math.abs(window.innerWidth - screenW) <= 1 && screenH > window.innerHeight) {
      root.setProperty("--app-h", `${screenH}px`);
    } else {
      root.removeProperty("--app-h");
    }
  };
  fitScreen();
  window.addEventListener("resize", fitScreen);
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <SkillTree />
  </StrictMode>
);
