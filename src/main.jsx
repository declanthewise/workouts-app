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

// TEMP diagnostics for the iOS 26 home-screen bottom gap — tap to dismiss.
if (navigator.standalone === true) {
  const probe = document.createElement("div");
  probe.style.cssText =
    "position:fixed;top:0;left:0;width:1px;height:100lvh;" +
    "padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);visibility:hidden";
  const box = document.createElement("div");
  box.style.cssText =
    "position:fixed;left:8px;right:8px;top:45%;z-index:9999;background:#000c;color:#fff;" +
    "font:12px/1.4 ui-monospace,monospace;padding:10px;border-radius:8px;white-space:pre";
  box.onclick = () => box.remove();
  const report = () => {
    const cs = getComputedStyle(probe);
    const root = document.querySelector("#root > div");
    const r = root?.getBoundingClientRect();
    box.textContent = [
      `screen ${screen.width}x${screen.height}  dpr ${devicePixelRatio}`,
      `inner ${innerWidth}x${innerHeight}`,
      `visualViewport ${visualViewport?.width}x${visualViewport?.height} top ${visualViewport?.offsetTop}`,
      `docEl client ${document.documentElement.clientHeight}`,
      `100lvh ${probe.offsetHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)}`,
      `safe top ${cs.paddingTop} bottom ${cs.paddingBottom}`,
      `--app-h ${document.documentElement.style.getPropertyValue("--app-h") || "(unset)"}`,
      `page root top ${r?.top} bottom ${r?.bottom}`,
      `(tap to dismiss)`,
    ].join("\n");
  };
  window.addEventListener("load", () => {
    document.body.append(probe, box);
    report();
    setTimeout(report, 1000);
  });
}
