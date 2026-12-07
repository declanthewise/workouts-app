import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import SkillTree from "./App";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <SkillTree />
  </StrictMode>
);

// Cache the app on the device so home-screen launches skip the network
// (public/sw.js). Production only: in dev it would serve stale modules.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js"));
}
