import { useState, useEffect, useLayoutEffect, useCallback, useRef, forwardRef, Fragment } from "react";
import { TREES } from "./data/trees";
import { EQUIPMENT_IDS, nodeUnlocked } from "./data/equipment";
import { fade, GRAIN, BRAND_GRADIENT, STOP, STOP_GRADIENT, DIMMED_PAGE } from "./theme";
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
  const [showWelcome, setShowWelcome] = useState(() => {
    try {
      return !localStorage.getItem(WELCOME_KEY);
    } catch {
      return false;
    }
  });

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
  // Start workout works from any view (it returns to home, where the session
  // plays out); during a session the Start slot holds Stop workout instead.
  const canStart = !workoutActive;

  // The session runs inside the home rows; navigating away doesn't pause it —
  // rest is rest, the clock keeps running until the workout is stopped.
  const ws = useWorkoutSession(workoutActive, activeLevels);

  // iOS fills the strip behind the status bar with the body's background
  // color (the fixed page root keeps the dialog overlays from reaching it), so
  // while any dialog is open the body takes the dimmed page color. The body
  // itself is never visible — the fixed root covers it.
  const dialogOpen =
    showWelcome || showWarmUp || confirmStop || !!openExercise || !!equipPrompt || !!ws?.isComplete;
  // Timing matters, and differs by direction (found by testing on iOS 26):
  // the dimmed color must land just *after* the overlay first paints
  // (useEffect), while the page color must land in the *same* frame the
  // overlay unmounts (useLayoutEffect). Either timing alone gets one of the
  // two states wrong.
  useEffect(() => {
    if (dialogOpen) document.body.style.backgroundColor = DIMMED_PAGE;
  }, [dialogOpen]);
  useLayoutEffect(() => {
    if (!dialogOpen) document.body.style.backgroundColor = "#faf8f4";
  }, [dialogOpen]);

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
        body { margin: 0; overflow: hidden; background: #faf8f4; }
        #root { height: 100dvh; }
        * { -webkit-tap-highlight-color: transparent; }
        .rows-scroller::-webkit-scrollbar { display: none; }
        .press { transition: transform 0.12s ease; }
        .press:active { transform: scale(0.965); }
      ` }} />
      {/* iOS 26 colors the strip behind the status bar from the background-color
          of the topmost fixed element at the top edge — otherwise the fixed page
          root (always cream), since dialog overlays dim with an image. While a
          dialog is open this thin bar sits above every overlay in the dimmed page
          color. It's mounted only then, never just recolored: iOS doesn't notice
          a color change on a fixed element that stays put, so with the bar gone
          it re-samples the root and the strip returns to cream. */}
      {dialogOpen && (
        <div aria-hidden style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          height: "4px",
          backgroundColor: DIMMED_PAGE,
          zIndex: 30,
        }} />
      )}
      <div style={{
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
        paddingTop: "env(safe-area-inset-top, 0px)",
      }}>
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
              // a faint accent hairline in a small gap separates them.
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
                        background: `linear-gradient(to right, transparent, ${fade(t.color, 0.45)} 15%, ${fade(t.color, 0.45)} 85%, transparent)`,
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
        <div style={{
          backgroundColor: "#f6f2ea",
          backgroundImage: GRAIN,
          borderTop: "1px solid #e3dccd",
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
                onClick={() => (ws?.isComplete ? setWorkoutActive(false) : setConfirmStop(true))}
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
              onClick={() => setShowWarmUp(true)}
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
          setView("home");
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
