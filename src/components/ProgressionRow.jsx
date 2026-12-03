import { useRef, useEffect, useState } from "react";
import { nodeUnlocked } from "../data/equipment";
import { fade, BRAND } from "../theme";
import { SETS } from "../useWorkoutSession";

const TILE_W = 190;
const TILE_MIN_H = 52;
const LABEL_W = 84;
const ROW_MIN_H = 72;
// Gap between tiles. Wide enough that the right chevron (which sits just past
// the active tile) doesn't overlap the next tile.
const GAP = 32;
// Symmetric spacers center tile[0] and tile[last] in the viewport at the scroll extremes.
const SPACER = `calc(50% - ${TILE_W / 2 + GAP}px)`;
// The session action circle floats in the highlighted row, centered in the
// space from just past the active tile to 12px shy of the right edge.
const NOTE_LEFT = `calc(50% + ${TILE_W / 2 + 10}px)`;
// The action circle is a touch bigger than the row (72px), overhanging it
// slightly top and bottom; it shrinks to stay round on narrow viewports.
const ACTION_SIZE = 80;
// The highlight band wraps the row label and the active tile, stopping just
// past the tile's right edge so the action circle sits outside it.
const BAND_RIGHT = `calc(50% - ${TILE_W / 2 + 8}px)`;

// Previous tiles fully hidden (alpha=0 up to just before the active tile).
// Active tile opaque. Past the active tile, fades so the next tile shows faded.
const EDGE_FADE_MASK = `linear-gradient(to right, ` +
  `rgba(0,0,0,0) 0, ` +
  `rgba(0,0,0,0) calc(50% - ${TILE_W / 2 + GAP}px), ` +
  `rgba(0,0,0,1) calc(50% - ${TILE_W / 2}px), ` +
  `rgba(0,0,0,1) calc(50% + ${TILE_W / 2}px), ` +
  `rgba(0,0,0,0.6) calc(50% + ${TILE_W / 2 + GAP}px), ` +
  `rgba(0,0,0,0) 100%)`;

function fmt(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

// `session` is null outside a workout. During one it carries this row's slice
// of the session: { level, phase, role, setsDone, dropped,
// restRemaining, restTotal, onMarkDone, onSkipRest }.
// The row whose movement is in play (active, or resting with the countdown)
// is highlighted with an accent band; rows not in play dim to view-only.
export default function ProgressionRow({ tree, activeLevel, owned, session, onLevelChange, onOpenInstructions, onRequestEquipment, rowRef }) {
  const scrollerRef = useRef(null);
  const tileRefs = useRef([]);
  const rafRef = useRef(null);
  const inSession = session != null;
  // During a session the row displays the session's frozen level, so a
  // mid-session equipment re-clamp can't desync the tiles from the queue.
  const displayLevel = inSession ? session.level : activeLevel;
  // The tile currently in the center column (locked or not) — drives the chevrons,
  // which step one tile at a time so grayed tiles stay reachable.
  const [centered, setCentered] = useState(activeLevel ?? 0);

  const unlocked = tree.nodes.map((n) => nodeUnlocked(n, owned));

  // Set scrollLeft directly rather than scrollIntoView so we never perturb the
  // vertical scroll position of the rows column above us. Computed from static
  // geometry — the leading spacer puts tile[i]'s centered position exactly at
  // i*(TILE_W+GAP).
  const centerTile = (idx) => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    scroller.scrollLeft = idx * (TILE_W + GAP);
  };

  // Center without animation on mount, and again whenever session mode
  // toggles: entering snaps to the frozen level, leaving snaps back to the
  // live selection. (Not on every level change — mid-swipe re-centering would
  // fight the user's scroll.)
  useEffect(() => {
    if (displayLevel != null) centerTile(displayLevel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inSession]);

  // Follow selection changes made from outside the row — gear added or removed
  // (first-launch checklist, a tile's + prompt) re-clamps the level, e.g. to
  // Ring Pallof Press when there's no band. Swipes set `centered` and the
  // level together, so a level that disagrees with `centered` came from
  // elsewhere; jump to it.
  useEffect(() => {
    if (inSession || activeLevel == null || activeLevel === centered) return;
    centerTile(activeLevel);
    setCentered(activeLevel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLevel]);

  const handleScroll = () => {
    if (inSession) return; // scroller is locked during a workout
    if (rafRef.current != null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const scroller = scrollerRef.current;
      if (!scroller) return;
      const scrollerRect = scroller.getBoundingClientRect();
      const scrollerCenter = scrollerRect.left + scrollerRect.width / 2;
      let closest = -1;
      let closestDist = Infinity;
      tileRefs.current.forEach((tile, i) => {
        if (!tile) return;
        const rect = tile.getBoundingClientRect();
        const dist = Math.abs(rect.left + rect.width / 2 - scrollerCenter);
        if (dist < closestDist) {
          closestDist = dist;
          closest = i;
        }
      });
      if (closest < 0) return;
      setCentered(closest);
      // Locked tiles can be centered for visibility, but only an unlocked tile
      // becomes the selected level.
      if (unlocked[closest] && closest !== activeLevel) {
        onLevelChange(tree.id, closest);
      }
    });
  };

  const stepTo = (level) => {
    const tile = tileRefs.current[level];
    if (!tile) return;
    tile.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  };

  // Chevrons step through every tile (including grayed ones) for visibility.
  const canGoPrev = centered > 0;
  const canGoNext = centered < tree.nodes.length - 1;

  // Rows with a session role stay lit: the pair in play (or, during a
  // phase's trailing rest, the resting row plus the previewed next pair).
  // Everything else — and rows with no unlocked tile — sits back, view-only.
  const dimRow = inSession && (session.dropped || session.role == null);
  // Finished rows stay on the page with their filled set dots, grayed out so
  // they read as done rather than upcoming.
  const doneRow = inSession && !session.dropped && session.setsDone >= SETS && session.role !== "resting";

  // The movement in play gets the highlight band: the row to do now, or the
  // one whose rest countdown is ticking.
  const highlighted = inSession && (session.role === "active" || session.role === "resting");

  return (
    <>
      <style>{`
        .tile-scroller::-webkit-scrollbar { display: none; }
        @keyframes action-in { from { opacity: 0; transform: scale(0.8); } }
      `}</style>
      <div ref={rowRef} style={{
        flex: "1 0 auto",
        minHeight: `${ROW_MIN_H}px`,
        display: "flex",
        flexDirection: "row",
        alignItems: "stretch",
        position: "relative",
        opacity: dimRow ? 0.45 : 1,
        filter: doneRow ? "grayscale(1)" : "none",
        pointerEvents: dimRow ? "none" : "auto",
        transition: "opacity 0.3s ease, filter 0.3s ease",
      }}>
        {/* Highlight band behind the movement in play: an accent wash across
            the row with a solid accent bar on the left edge. Always mounted
            so it fades in and out as the workout moves between rows. */}
        <span aria-hidden style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: "8px",
          right: BAND_RIGHT,
          borderRadius: "14px",
          background: fade(tree.color, 0.09),
          border: `1px solid ${fade(tree.color, 0.28)}`,
          overflow: "hidden",
          opacity: highlighted ? 1 : 0,
          transition: "opacity 0.3s ease",
          pointerEvents: "none",
        }}>
          <span style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: "4px", background: tree.color }} />
        </span>
        <div
          ref={scrollerRef}
          onScroll={handleScroll}
          className="tile-scroller"
          style={{
            // Positioned so it paints above the highlight band.
            position: "relative",
            flex: 1,
            minWidth: 0,
            display: "flex",
            alignItems: "stretch",
            gap: `${GAP}px`,
            overflowX: inSession ? "hidden" : "auto",
            overflowY: "hidden",
            scrollSnapType: inSession ? "none" : "x mandatory",
            scrollbarWidth: "none",
            msOverflowStyle: "none",
            WebkitOverflowScrolling: "touch",
            // overflow-x: auto forces vertical clipping too, which would cut
            // off the selected tile's shadow. Negative margins with matching
            // extra padding keep the tiles in place (5px inset, as before) but
            // give the shadow room to paint past the row's edges.
            marginTop: "-10px",
            marginBottom: "-14px",
            paddingTop: "15px",
            paddingBottom: "19px",
            maskImage: EDGE_FADE_MASK,
            WebkitMaskImage: EDGE_FADE_MASK,
          }}
        >
          {/* Leading spacer lets tile[0] reach the viewport center at scrollLeft = 0. */}
          <div style={{ flex: `0 0 ${SPACER}` }} aria-hidden />
          {tree.nodes.map((ex, i) => {
            const isSelected = i === displayLevel;
            const isLocked = !unlocked[i];
            // Only the selected tile of a current-phase row has a live role.
            const role = inSession && isSelected && session.phase === "current" ? session.role : null;
            // During a workout only the movement being trained shows; the
            // rest of the progression (the faded next tile at the right
            // edge) steps aside. Rows dropped from the session have no
            // selected tile, so they keep just the grayed tile in the center.
            const tileOpacity = inSession && i !== (displayLevel ?? centered) ? 0 : 1;
            return (
              <div
                key={i}
                ref={(el) => (tileRefs.current[i] = el)}
                style={{
                  position: "relative",
                  flex: `0 0 ${TILE_W}px`,
                  minHeight: `${TILE_MIN_H}px`,
                  scrollSnapAlign: "center",
                  display: "flex",
                  opacity: tileOpacity,
                  // Hidden tiles must not take taps (or sit in the a11y
                  // tree). Visibility flips at the end of the fade-out and
                  // the start of the fade-in, so the fade still shows.
                  visibility: tileOpacity ? "visible" : "hidden",
                  transition: "opacity 0.3s ease, visibility 0.3s",
                }}
              >
                <button
                  type="button"
                  // Tapping a side tile acts like a swipe: it slides into the
                  // center column, and the scroll handler selects it from
                  // there (if unlocked). Tapping the centered tile opens its
                  // instructions — in a workout or not — or, when locked, the
                  // equipment prompt. Logging a set lives solely on the Done
                  // circle.
                  onClick={() => {
                    if (!inSession && i !== centered) stepTo(i);
                    else if (isLocked) onRequestEquipment(tree.id, i, ex);
                    else onOpenInstructions({ ...ex, color: tree.color });
                  }}
                  aria-label={ex.name}
                  style={{
                    position: "relative",
                    flex: 1,
                    minWidth: 0,
                    // 12px sides so the longest name ("Parallel Bar Support Hold"
                    // at 13.5px ≈ 159px) fits the 190px tile on one line.
                    padding: "10px 12px",
                    borderRadius: "13px",
                    background: isSelected
                      ? `linear-gradient(0deg, ${fade(tree.color, 0.1)}, ${fade(tree.color, 0.1)}), #fff`
                      : isLocked ? "#faf7f1" : "#fffdf9",
                    border: isSelected
                      ? `1px solid ${fade(tree.color, 0.45)}`
                      : isLocked ? "1px dashed #ddd5c6" : "1px solid #ece5d8",
                    boxShadow: isSelected
                      ? `0 2px 8px ${fade(tree.color, 0.18)}, 0 1px 3px rgba(40,30,20,0.06)`
                      : isLocked ? "none" : "0 1px 2px rgba(40,30,20,0.04)",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                    alignItems: "flex-start",
                    fontFamily: "'DM Sans', sans-serif",
                    cursor: "pointer",
                    textAlign: "left",
                    transition: "box-shadow 0.2s ease, background 0.2s ease, border-color 0.2s ease, opacity 0.3s ease",
                  }}
                >
                  {/* Progress sits along the tile's top edge, on the same
                      line as the circled-? button in the opposite corner.
                      Every tile carries it so the faded neighbors mirror
                      the selected tile's layout. */}
                  {inSession && !session.dropped && isSelected ? (
                    // Sets done this session (full for finished phases,
                    // empty for upcoming ones).
                    <span aria-hidden style={{ position: "absolute", top: "12px", left: "12px", display: "flex", gap: "5px" }}>
                      {Array.from({ length: SETS }).map((_, j) => (
                        <span key={j} style={{
                          width: "9px",
                          height: "9px",
                          borderRadius: "50%",
                          boxSizing: "border-box",
                          background: j < session.setsDone ? tree.color : "transparent",
                          border: `1.5px solid ${j < session.setsDone ? tree.color : fade(tree.color, 0.35)}`,
                        }} />
                      ))}
                    </span>
                  ) : (
                    <span aria-hidden style={{ position: "absolute", top: "15px", left: "12px", display: "flex", gap: "3px" }}>
                      {tree.nodes.map((_, j) => (
                        <span key={j} style={{
                          width: "9px",
                          height: "3px",
                          borderRadius: "2px",
                          background: isLocked
                            ? (j <= i ? "#c5beb0" : "#e8e2d5")
                            : (j <= i ? tree.color : fade(tree.color, 0.22)),
                        }} />
                      ))}
                    </span>
                  )}
                  <span style={{
                    fontSize: "13.5px",
                    fontWeight: isSelected ? 700 : 500,
                    lineHeight: 1.2,
                    minWidth: 0,
                    whiteSpace: "nowrap",
                    color: isLocked ? "#b0a89b" : "#3a352e",
                    // The progress row rides along the top edge; nudge the
                    // name down (flex-center splits the margin in half) so
                    // it balances the space below it.
                    marginTop: "13px",
                  }}>
                    {ex.name}
                  </span>
                </button>
                {/* Stays available mid-session (on rows still in the workout)
                    so instructions are one tap away. */}
                {isSelected && !isLocked && (!inSession || !session.dropped) && (
                  <button
                    type="button"
                    aria-label={`How to do ${ex.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenInstructions({ ...ex, color: tree.color });
                    }}
                    style={{
                      // Circle center sits 16.5px from the tile top — the same
                      // line the progress dots/ticks run along.
                      position: "absolute",
                      top: "4px",
                      right: "4px",
                      padding: "4px 8px",
                      background: "none",
                      border: "none",
                      color: tree.color,
                      cursor: "pointer",
                      lineHeight: 0,
                    }}
                  >
                    <svg width="17" height="17" viewBox="0 0 17 17" fill="none" aria-hidden>
                      <circle cx="8.5" cy="8.5" r="7.75" stroke="currentColor" strokeWidth="1.4" />
                      <text
                        x="8.5"
                        y="12.2"
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="700"
                        fontFamily="'DM Sans', sans-serif"
                        fill="currentColor"
                      >
                        ?
                      </text>
                    </svg>
                  </button>
                )}
                {isLocked && !inSession && (
                  <button
                    type="button"
                    aria-label={`Add equipment for ${ex.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      // On a side tile the + slides it over like the tile
                      // itself; only once centered does it ask about gear.
                      if (i !== centered) stepTo(i);
                      else onRequestEquipment(tree.id, i, ex);
                    }}
                    style={{
                      position: "absolute",
                      top: "2px",
                      right: "4px",
                      padding: "2px 8px",
                      background: "none",
                      border: "none",
                      color: tree.color,
                      cursor: "pointer",
                      fontFamily: "'DM Sans', sans-serif",
                      fontSize: "22px",
                      fontWeight: 400,
                      lineHeight: 1,
                    }}
                  >
                    +
                  </button>
                )}
              </div>
            );
          })}
          {/* Trailing spacer lets tile[last] reach the viewport center at max scroll. */}
          <div style={{ flex: `0 0 ${SPACER}` }} aria-hidden />
        </div>
        {/* Action circle: floats on its own beside the active tile in the
            highlighted row. A green Done logs the set; once tapped it turns
            into the rest button — countdown inside, progress ring around the
            outside — and a tap skips 10s. Drawn in one SVG viewBox so it
            scales down whole on narrow viewports. Keyed on role so each
            state pops in fresh. */}
        {highlighted && (
          <button
            type="button"
            onClick={session.role === "active" ? session.onMarkDone : session.onSkipRest}
            aria-label={session.role === "active"
              ? `Done with set ${session.setsDone + 1} of ${SETS}`
              : "Skip 10 seconds of rest"}
            className="press"
            style={{
              position: "absolute",
              left: NOTE_LEFT,
              right: "8px",
              // Centered on the row, overhanging it a little (no transform —
              // the .press scale owns that).
              top: `calc(50% - ${ACTION_SIZE / 2}px)`,
              height: `${ACTION_SIZE}px`,
              zIndex: 1,
              padding: 0,
              background: "none",
              border: "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
            }}
          >
            <ActionCircle
              key={session.role}
              resting={session.role === "resting"}
              remaining={session.restRemaining}
              total={session.restTotal}
              gradId={`done-grad-${tree.id}`}
            />
          </button>
        )}
        <div style={{
          position: "absolute",
          left: 0,
          top: 0,
          bottom: 0,
          width: `${LABEL_W}px`,
          display: "flex",
          alignItems: "center",
          paddingLeft: "16px",
          fontFamily: "'Fraunces', serif",
          fontSize: "15px",
          fontWeight: 600,
          color: "#4d463c",
          lineHeight: 1.15,
          pointerEvents: "none",
          zIndex: 1,
        }}>
          <div>{tree.name}</div>
        </div>
        {!inSession && canGoPrev && (
          <button
            type="button"
            aria-label="Previous progression"
            onClick={() => stepTo(centered - 1)}
            style={chevronStyle({ side: "left", color: tree.color })}
          >
            <Chevron direction="left" />
          </button>
        )}
        {!inSession && canGoNext && (
          <button
            type="button"
            aria-label="Next progression"
            onClick={() => stepTo(centered + 1)}
            style={chevronStyle({ side: "right", color: tree.color })}
          >
            <Chevron direction="right" />
          </button>
        )}
      </div>
    </>
  );
}

function chevronStyle({ side, color }) {
  // Left chevron sits just to the left of the active tile (in the empty space
  // past the row name). Right chevron sits just inside the faded next tile.
  const leftOffset = `calc(50% - ${TILE_W / 2 + 28}px)`;
  const rightOffset = `calc(50% + ${TILE_W / 2 + 6}px)`;
  return {
    position: "absolute",
    top: "50%",
    transform: "translateY(-50%)",
    left: side === "left" ? leftOffset : rightOffset,
    width: "22px",
    height: "22px",
    border: "none",
    background: "transparent",
    color,
    opacity: 0.7,
    cursor: "pointer",
    padding: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  };
}

function Chevron({ direction }) {
  const d = direction === "left" ? "M7.5 2.5L3.5 6.5L7.5 10.5" : "M4.5 2.5L8.5 6.5L4.5 10.5";
  return (
    <svg width="12" height="13" viewBox="0 0 12 13" fill="none" aria-hidden>
      <path d={d} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// viewBox size. The Done circle fills it edge to edge; the rest ring traces
// that same outer edge, so the button keeps its size as it flips to rest.
const ACTION_VB = 56;
const RING_SW = 3;
const RING_R = ACTION_VB / 2 - RING_SW / 2 - 0.5;
const CORE_R = 22;
const DONE_R = ACTION_VB / 2 - 1; // 1 unit spare for the drop shadow

function ActionCircle({ resting, remaining, total, gradId }) {
  const c = ACTION_VB / 2;
  const circumference = 2 * Math.PI * RING_R;
  const pct = total > 0 ? (total - remaining) / total : 0;
  return (
    <svg
      viewBox={`0 0 ${ACTION_VB} ${ACTION_VB}`}
      aria-hidden
      style={{
        // ACTION_SIZE tall; shrinks (staying round) if the space beside the
        // tile is narrower than that.
        height: "100%",
        width: "auto",
        maxWidth: "100%",
        aspectRatio: "1",
        display: "block",
        overflow: "visible",
        animation: "action-in 0.25s ease",
      }}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7da06c" />
          <stop offset="1" stopColor={BRAND} />
        </linearGradient>
        {/* Edge light: a bright lip along the top, a darker one along the
            bottom — the circle's version of the pill buttons' inset highlight. */}
        <linearGradient id={`${gradId}-rim`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.45" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.7" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.14" />
        </linearGradient>
      </defs>
      {resting ? (
        <>
          <circle cx={c} cy={c} r={RING_R} fill="none" stroke="#e8e2d5" strokeWidth={RING_SW} />
          <circle
            cx={c}
            cy={c}
            r={RING_R}
            fill="none"
            stroke={BRAND}
            strokeWidth={RING_SW}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - pct)}
            transform={`rotate(-90 ${c} ${c})`}
            style={{ transition: "stroke-dashoffset 0.3s linear" }}
          />
          <circle
            cx={c}
            cy={c}
            r={CORE_R}
            fill="#fffdf9"
            stroke={fade(BRAND, 0.3)}
            strokeWidth="1"
            style={{ filter: "drop-shadow(0 1.5px 2px rgba(40,30,20,0.14))" }}
          />
          <text x={c} y={c - 2} textAnchor="middle" fontFamily="'Fraunces', serif" fontStyle="italic" fontWeight="600" fontSize="12.5" fill={BRAND}>
            Rest
          </text>
          <text x={c} y={c + 11} textAnchor="middle" fontFamily="'DM Sans', sans-serif" fontWeight="700" fontSize="12" fill="#3a352e" style={{ fontVariantNumeric: "tabular-nums" }}>
            {fmt(remaining)}
          </text>
        </>
      ) : (
        <>
          <circle
            cx={c}
            cy={c}
            r={DONE_R}
            fill={`url(#${gradId})`}
            style={{ filter: `drop-shadow(0 2.5px 3.5px ${fade(BRAND, 0.5)})` }}
          />
          <circle cx={c} cy={c} r={DONE_R - 0.75} fill="none" stroke={`url(#${gradId}-rim)`} strokeWidth="1.5" />
          {/* A check above the label says "log it" at a glance. */}
          <path
            d={`M${c - 5} ${c - 6.5} l3.4 3.4 l6.6 -6.8`}
            fill="none"
            stroke="#fff"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text x={c} y={c + 11} textAnchor="middle" fontFamily="'DM Sans', sans-serif" fontWeight="700" fontSize="12" letterSpacing="0.3" fill="#fff">
            Done
          </text>
        </>
      )}
    </svg>
  );
}
