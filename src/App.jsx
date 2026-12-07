import { useState, useEffect, useLayoutEffect, useCallback, useRef, forwardRef, Fragment } from "react";
import { TREES } from "./data/trees";
import { EQUIPMENT_IDS, nodeUnlocked } from "./data/equipment";
import { fade, GRAIN, BRAND_GRADIENT, STOP, STOP_GRADIENT, CHROME, CHROME_LINE } from "./theme";
import ProgressionRow from "./components/ProgressionRow";
import About from "./components/About";
import MyGym from "./components/MyGym";
import Instructions from "./components/Instructions";
import EquipmentPrompt from "./components/EquipmentPrompt";
import Onboarding from "./components/Onboarding";
import StopConfirm from "./components/StopConfirm";
import WarmUp from "./components/WarmUp";
import WorkoutComplete from "./components/WorkoutComplete";
import useWorkoutSession from "./useWorkoutSession";

const STORAGE_KEY = "homebody.activeLevels.v1";
const EQUIP_KEY = "homebody.equipment.v1";
const WELCOME_KEY = "homebody.welcomed.v1";
const WELCOME_DELAY = 600; // ms; see showWelcome
// Start/Stop workout from My Gym or About: show home this long (the tab
// underline's slide) before the dialog opens.
const HOME_FIRST_DELAY = 300; // ms
// Launch: how long the page stays invisible, then how long it fades in. See
// the page root's animation.
const PAGE_IN_HOLD = 120; // ms
const PAGE_IN_FADE = 180; // ms
// Height of the hairline gap between the pair/triplet groups of rows.
const GROUP_GAP = 8;

function loadActiveLevels() {
  const defaults = Object.fromEntries(TREES.map((t) => [t.id, 0]));
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const saved = JSON.parse(raw);
    // Overlay saved values onto defaults so new/removed trees don't break the shape,
    // and clamp in case a progression got shorter.
    return Object.fromEntries(
      TREES.map((t) => {
        const v = saved?.[t.id];
        const maxIdx = t.nodes.length - 1;
        const level = Number.isInteger(v) && v >= 0 && v <= maxIdx ? v : 0;
        return [t.id, level];
      })
    );
  } catch {
    return defaults;
  }
}

function loadOwned() {
  try {
    const raw = localStorage.getItem(EQUIP_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return new Set();
    // "parallettes" was renamed to "dipbars"; carry old saves over.
    const ids = arr.map((id) => (id === "parallettes" ? "dipbars" : id));
    return new Set(ids.filter((id) => EQUIPMENT_IDS.has(id)));
  } catch {
    return new Set();
  }
}

// Keep every row's selected level on an unlocked tile for the current equipment.
// Prefer the nearest unlocked tile at or below the current one; a row with no
// unlocked tile at all (e.g. Pull-up with no bar) becomes null and is treated as
// locked everywhere downstream.
function clampLevels(levels, owned) {
  const out = {};
  for (const t of TREES) {
    const unlocked = t.nodes.map((n, i) => (nodeUnlocked(n, owned) ? i : -1)).filter((i) => i >= 0);
    if (unlocked.length === 0) {
      out[t.id] = null;
      continue;
    }
    const cur = levels[t.id];
    if (cur != null && unlocked.includes(cur)) {
      out[t.id] = cur;
      continue;
    }
    if (cur == null) {
      // Row just became available — start at the easiest unlocked tile.
      out[t.id] = unlocked[0];
      continue;
    }
    // Current selection got locked — fall back to the nearest unlocked tile below it.
    const below = unlocked.filter((i) => i <= cur);
    out[t.id] = below.length ? below[below.length - 1] : unlocked[0];
  }
  return out;
}

export default function App() {
  const [owned, setOwned] = useState(loadOwned);
  const [activeLevels, setActiveLevels] = useState(() => clampLevels(loadActiveLevels(), loadOwned()));
  const [view, setView] = useState("home"); // "home" | "about" | "gym"
  const [openExercise, setOpenExercise] = useState(null);
  const [equipPrompt, setEquipPrompt] = useState(null); // { treeId, nodeIndex, node }
  const [workoutActive, setWorkoutActive] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const [showWarmUp, setShowWarmUp] = useState(false);
  // Onboarding opens a beat after launch, not on first paint: launched from
  // the home screen, iOS picks the status-bar strip's color once from the
  // page's top edge, and a dialog already dimming the page then left the strip
  // stuck gray.
  const [showWelcome, setShowWelcome] = useState(false);
  useEffect(() => {
    let welcomed = true;
    try {
      welcomed = !!localStorage.getItem(WELCOME_KEY);
    } catch {
      // Storage disabled — skip onboarding.
    }
    if (!welcomed) {
      const t = setTimeout(() => setShowWelcome(true), WELCOME_DELAY);
      return () => clearTimeout(t);
    }
  }, []);

  const dismissWelcome = () => {
    try {
      localStorage.setItem(WELCOME_KEY, "1");
    } catch {
      // Storage disabled — it'll just show again next visit.
    }
    setShowWelcome(false);
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(activeLevels));
    } catch {
      // Quota exceeded or storage disabled — nothing to do.
    }
  }, [activeLevels]);

  useEffect(() => {
    try {
      localStorage.setItem(EQUIP_KEY, JSON.stringify([...owned]));
    } catch {
      // Quota exceeded or storage disabled — nothing to do.
    }
    // Re-clamp selections whenever ownership changes so nothing sits on a locked tile.
    setActiveLevels((prev) => clampLevels(prev, owned));
  }, [owned]);

  const toggleEquipment = (id) => {
    setOwned((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Confirming a locked tile's gear adds the chosen equipment, and selects that
  // tile as the row's level only if the added gear actually unlocks it.
  const confirmEquipment = (treeId, nodeIndex, node, addIds) => {
    const nextOwned = new Set(owned);
    addIds.forEach((id) => nextOwned.add(id));
    setOwned(nextOwned);
    if (nodeUnlocked(node, nextOwned)) {
      setActiveLevels((prev) => ({ ...prev, [treeId]: nodeIndex }));
    }
  };

  const isHome = view === "home";

  // Start/Stop workout act on the home rows: from another view, switch home
  // and let it land before the dialog opens; already home, act at once.
  const homeFirstTimer = useRef(null);
  useEffect(() => () => clearTimeout(homeFirstTimer.current), []);
  const homeFirst = (action) => {
    clearTimeout(homeFirstTimer.current);
    if (isHome) return action();
    setView("home");
    homeFirstTimer.current = setTimeout(action, HOME_FIRST_DELAY);
  };
  // Start workout works from any view (it returns to home, where the session
  // plays out); during a session the Start slot holds Stop workout instead.
  const canStart = !workoutActive;

  // The session runs inside the home rows; navigating away doesn't pause it —
  // rest is rest, the clock keeps running until the workout is stopped.
  const ws = useWorkoutSession(workoutActive, activeLevels);

  // The workout follows itself down the page without hiding where it's been:
  // finished rows stay in place (grayed), and the column only scrolls when
  // the pair coming into focus isn't fully on screen (short viewports) —
  // just far enough to bring it into view, first row at the top. Completing
  // or stopping glides back to the top.
  const rowRefs = useRef({});
  const rowsRef = useRef(null);
  const prevPhaseRef = useRef(null);

  // The rows column is only a scroll container when its rows don't fit: iOS 26
  // softens the top edge of any scroll container under the status bar in a
  // home-screen app, even one with nothing to scroll.
  const [rowsOverflow, setRowsOverflow] = useState(false);
  useEffect(() => {
    const el = rowsRef.current;
    if (!el) return;
    const check = () => setRowsOverflow(el.scrollHeight > el.clientHeight + 1);
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [view]);

  // Dialog overlays stop at the footer so it never dims: publish its height.
  const footerRef = useRef(null);
  useEffect(() => {
    const el = footerRef.current;
    if (!el) return;
    const set = () =>
      document.documentElement.style.setProperty("--footer-h", `${el.offsetHeight}px`);
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const phase = ws ? (ws.isComplete ? "complete" : ws.focusPhaseIdx) : null;
    const prev = prevPhaseRef.current;
    prevPhaseRef.current = phase;
    const scroller = rowsRef.current;
    if (phase === prev || !scroller) return;
    if (phase == null || phase === "complete") {
      if (prev != null) scroller.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    // Phase p's rows are TREES indices 2p.. (the core triplet runs to the end).
    const firstRow = rowRefs.current[phase * 2];
    const lastIdx = phase === 3 ? TREES.length - 1 : phase * 2 + 1;
    const lastRow = rowRefs.current[lastIdx];
    if (!firstRow || !lastRow) return;
    const box = scroller.getBoundingClientRect();
    const top = firstRow.getBoundingClientRect().top - box.top;
    const bottom = lastRow.getBoundingClientRect().bottom - box.top;
    if (top >= 0 && bottom <= scroller.clientHeight) return;
    scroller.scrollTo({ top: scroller.scrollTop + top, behavior: "smooth" });
  }, [ws?.focusPhaseIdx, ws?.isComplete]);

  // Sliding underline that glides between the active page's title across the header.
  const rowRef = useRef(null);
  const tabRefs = { home: useRef(null), about: useRef(null), gym: useRef(null) };
  const [indicator, setIndicator] = useState(null);

  const measureIndicator = useCallback(() => {
    const el = tabRefs[view]?.current;
    const row = rowRef.current;
    if (!el || !row) return;
    const er = el.getBoundingClientRect();
    const rr = row.getBoundingClientRect();
    setIndicator({ left: er.left - rr.left, top: er.bottom - rr.top, width: er.width });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  useLayoutEffect(measureIndicator, [measureIndicator]);

  useEffect(() => {
    window.addEventListener("resize", measureIndicator);
    let cancelled = false;
    // Font swap (Fraunces/DM Sans) changes title widths — remeasure once they load.
    if (document.fonts?.ready) document.fonts.ready.then(() => !cancelled && measureIndicator());
    return () => {
      cancelled = true;
      window.removeEventListener("resize", measureIndicator);
    };
  }, [measureIndicator]);

  return (
    <>
      <link
        href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,wght@0,300;0,400;0,500;0,600;0,700&family=Fraunces:ital,wght@0,300;0,500;0,600;0,700;1,400;1,500;1,600&display=swap"
        rel="stylesheet"
      />
      <style dangerouslySetInnerHTML={{ __html: `
        html, body { height: 100%; }
        body { margin: 0; overflow: hidden; background: ${CHROME}; }
        #root { height: 100dvh; }
        * { -webkit-tap-highlight-color: transparent; }
        .rows-scroller::-webkit-scrollbar { display: none; }
        .press { transition: transform 0.12s ease; }
        .press:active { transform: scale(0.965); }
        @keyframes page-in { from { opacity: 0; } }
      ` }} />
      <div style={{
        // Launched from the home screen, iOS shows the web view's first few
        // frames stretched to the full screen height, then snaps them back,
        // so the rows visibly jump up. Holding the page invisible (plain
        // cream body) for a beat, then fading it in, gives iOS nothing to
        // stretch. Runs once: this root never remounts.
        animation: `page-in ${PAGE_IN_FADE}ms ease-out ${PAGE_IN_HOLD}ms both`,
        backgroundColor: "#faf8f4",
        backgroundImage: GRAIN,
        color: "#3a352e",
        fontFamily: "'DM Sans', sans-serif",
        // Fixed to the screen rather than in normal flow: iOS 26 drops its
        // soft top-edge blur when a fixed layer covers the top of the screen
        // (as the dialog overlays do).
        position: "fixed",
        inset: 0,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}>
        {/* Top band: fills any safe area in the footer's color and closes with
            the footer's hairline, so the status bar (painted by iOS in the
            same color) reads as a header. Dialogs never dim it. */}
        <div aria-hidden style={{
          flexShrink: 0,
          height: "env(safe-area-inset-top, 0px)",
          backgroundColor: CHROME,
          backgroundImage: GRAIN,
          borderBottom: `1px solid ${CHROME_LINE}`,
          boxShadow: "0 1px 4px rgba(40,30,20,0.05)",
          position: "relative",
          zIndex: 2,
        }} />
        <div style={{
          maxWidth: "480px",
          margin: "0 auto",
          width: "100%",
          flex: 1,
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
        }}>
          {view === "about" ? (
            <About />
          ) : view === "gym" ? (
            <MyGym owned={owned} onToggle={toggleEquipment} />
          ) : (
          <div className="rows-scroller" ref={rowsRef} style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            // Bottom padding contains the last row's tile scroller, which
            // reaches 14px below its row so tile shadows aren't clipped —
            // otherwise the column always overflows and scrolls.
            padding: "6px 0 14px",
            minHeight: 0,
            overflowY: rowsOverflow ? "auto" : "visible",
            scrollbarWidth: "none",
            msOverflowStyle: "none",
            WebkitOverflowScrolling: "touch",
          }}>
            {TREES.map((t, idx) => {
              // Groups (pairs, then the core triplet) start at these indices;
              // a hairline (the header/footer line color) in a small gap separates them.
              const groupStart = idx === 2 || idx === 4 || idx === 6;
              return (
                <Fragment key={t.id}>
                  {groupStart && (
                    <div aria-hidden style={{
                      flexShrink: 0,
                      height: `${GROUP_GAP}px`,
                      padding: "0 8px",
                      display: "flex",
                      alignItems: "center",
                    }}>
                      <span style={{
                        flex: 1,
                        height: "1px",
                        // Full strength across most of the width, fading out
                        // only near the screen edges.
                        background: `linear-gradient(to right, transparent, ${CHROME_LINE} 15%, ${CHROME_LINE} 85%, transparent)`,
                      }} />
                    </div>
                  )}
                  <ProgressionRow
                    tree={t}
                    activeLevel={activeLevels[t.id]}
                    owned={owned}
                    session={ws ? {
                      ...ws.rowState(idx),
                      level: ws.levels[t.id],
                      restRemaining: ws.restRemaining,
                      restTotal: ws.restTotal,
                      onMarkDone: ws.markDone,
                      onSkipRest: ws.skipRest,
                    } : null}
                    onLevelChange={(treeId, level) =>
                      setActiveLevels((prev) =>
                        prev[treeId] === level ? prev : { ...prev, [treeId]: level }
                      )
                    }
                    onOpenInstructions={setOpenExercise}
                    onRequestEquipment={(treeId, nodeIndex, node) =>
                      setEquipPrompt({ treeId, nodeIndex, node })
                    }
                    rowRef={(el) => (rowRefs.current[idx] = el)}
                  />
                </Fragment>
              );
            })}
          </div>
          )}
        </div>
        {/* The header sits at the bottom of the screen, within thumb reach. */}
        <div ref={footerRef} style={{
          backgroundColor: CHROME,
          backgroundImage: GRAIN,
          borderTop: `1px solid ${CHROME_LINE}`,
          boxShadow: "0 -1px 4px rgba(40,30,20,0.05)",
          // Clear the iPhone home indicator in a home-screen web app.
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
          flexShrink: 0,
          width: "100%",
          position: "relative",
          zIndex: 2,
        }}>
          <div ref={rowRef} style={{
            position: "relative",
            maxWidth: "480px",
            margin: "0 auto",
            width: "100%",
            boxSizing: "border-box",
            padding: "14px 18px 12px",
            display: "flex",
            alignItems: "center",
            gap: "14px",
          }}>
            <div style={{ flex: 1, display: "flex", alignItems: "center", minWidth: 0 }}>
              <button
                type="button"
                onClick={() => setView("home")}
                style={{
                  background: "none",
                  border: "none",
                  padding: "4px 0",
                  cursor: "pointer",
                  fontSize: "20px",
                  fontWeight: 600,
                  fontFamily: "'Fraunces', serif",
                  letterSpacing: "-0.2px",
                  color: isHome ? "#3a352e" : "#8a8276",
                  transition: "color 0.2s ease",
                }}
              >
                <span ref={tabRefs.home}>Homebody<span style={{ color: "#b1794a" }}>.</span></span>
              </button>
            </div>
            {/* During a session the Start slot holds a red Stop button instead.
                Mid-session it asks for confirmation (a stray tap shouldn't kill
                the workout); once complete there's nothing to lose, so it ends
                immediately. */}
            {workoutActive ? (
              <button
                type="button"
                onClick={() =>
                  homeFirst(() => (ws?.isComplete ? setWorkoutActive(false) : setConfirmStop(true)))
                }
                className="press"
                style={{
                  flexShrink: 0,
                  position: "relative",
                  zIndex: 1,
                  background: STOP_GRADIENT,
                  border: "none",
                  padding: "8px 17px",
                  borderRadius: "10px",
                  cursor: "pointer",
                  fontFamily: "'DM Sans', sans-serif",
                  fontSize: "13px",
                  fontWeight: 700,
                  letterSpacing: "0.4px",
                  color: "#fff",
                  boxShadow: `0 2px 6px ${fade(STOP, 0.35)}, inset 0 1px 0 rgba(255,255,255,0.18)`,
                }}
              >
                Stop workout
              </button>
            ) : (
            <button
              type="button"
              onClick={() => homeFirst(() => setShowWarmUp(true))}
              disabled={!canStart}
              className="press"
              style={{
                flexShrink: 0,
                position: "relative",
                zIndex: 1,
                background: canStart ? BRAND_GRADIENT : "#e6e1d7",
                border: "none",
                padding: "8px 17px",
                borderRadius: "10px",
                cursor: canStart ? "pointer" : "default",
                fontFamily: "'DM Sans', sans-serif",
                fontSize: "13px",
                fontWeight: 700,
                letterSpacing: "0.4px",
                color: canStart ? "#fff" : "#a8a094",
                boxShadow: canStart
                  ? "0 2px 6px rgba(111,145,97,0.35), inset 0 1px 0 rgba(255,255,255,0.18)"
                  : "none",
                transition: "background 0.2s ease, box-shadow 0.2s ease",
              }}
            >
              Start workout
            </button>
            )}
            <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "14px", minWidth: 0 }}>
              <NavLink ref={tabRefs.gym} onClick={() => setView("gym")} active={view === "gym"}>My Gym</NavLink>
              <NavLink ref={tabRefs.about} onClick={() => setView("about")} active={view === "about"}>About</NavLink>
            </div>
            {indicator && (
              <span
                aria-hidden
                style={{
                  position: "absolute",
                  left: indicator.left,
                  top: indicator.top,
                  width: indicator.width,
                  height: "1.5px",
                  background: "#3a352e",
                  pointerEvents: "none",
                  transition: "left 0.28s ease, width 0.28s ease, top 0.28s ease",
                }}
              />
            )}
          </div>
        </div>
      </div>
      <Onboarding open={showWelcome} owned={owned} onToggle={toggleEquipment} onClose={dismissWelcome} />
      {/* Start workout opens the warm-up first; its Start begins the session. */}
      <WarmUp
        open={showWarmUp}
        onCancel={() => setShowWarmUp(false)}
        onStart={() => {
          setShowWarmUp(false);
          setWorkoutActive(true);
        }}
      />
      <WorkoutComplete open={!!ws?.isComplete} onEnd={() => setWorkoutActive(false)} />
      <StopConfirm
        open={confirmStop}
        onKeep={() => setConfirmStop(false)}
        onStop={() => {
          setConfirmStop(false);
          setWorkoutActive(false);
        }}
      />
      <Instructions exercise={openExercise} onClose={() => setOpenExercise(null)} />
      <EquipmentPrompt
        prompt={equipPrompt}
        owned={owned}
        onConfirm={(addIds) => {
          confirmEquipment(equipPrompt.treeId, equipPrompt.nodeIndex, equipPrompt.node, addIds);
          setEquipPrompt(null);
        }}
        onClose={() => setEquipPrompt(null)}
      />
    </>
  );
}

const NavLink = forwardRef(function NavLink({ onClick, active, children }, ref) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        background: "none",
        border: "none",
        padding: "4px 0",
        cursor: "pointer",
        fontFamily: "'DM Sans', sans-serif",
        fontSize: "13px",
        fontWeight: 500,
        whiteSpace: "nowrap",
        color: active ? "#3a352e" : "#8a8276",
        transition: "color 0.2s ease",
      }}
    >
      <span ref={ref}>{children}</span>
    </button>
  );
});
