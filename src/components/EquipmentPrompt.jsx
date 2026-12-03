import { useEffect, useRef, useState } from "react";
import { EQUIPMENT_NAME, EQUIPMENT_ARTICLE, unmetGroups } from "../data/equipment";
import { fade, BRAND, BRAND_GRADIENT, DIM_OVERLAY } from "../theme";

// Delay between the final answer and closing, so the chosen button's color change
// is perceptible before the popup dismisses.
const RESOLVE_DELAY = 420;

export default function EquipmentPrompt({ prompt, owned, onConfirm, onClose }) {
  // Per-piece answers (id -> true/false). Applied only once every piece is answered.
  const [answers, setAnswers] = useState({});
  const timerRef = useRef(null);

  useEffect(() => {
    setAnswers({});
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
    };
  }, [prompt]);

  useEffect(() => {
    if (!prompt) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [prompt, onClose]);

  if (!prompt) return null;

  const { node } = prompt;
  const groups = unmetGroups(node, owned);
  const options = [...new Set(groups.flat())];

  // Tail of "…do you have access to{tail}". "both/either" take no article; a lone
  // piece takes its own ("a:", "an:", or just ":" for plurals like rings).
  const tail = groups.length > 1
    ? (groups.length === 2 ? " both:" : " all of these:")
    : options.length > 1
      ? " either:"
      : EQUIPMENT_ARTICLE[options[0]] ? ` ${EQUIPMENT_ARTICLE[options[0]]}:` : ":";

  const answer = (id, has) => {
    if (timerRef.current) return; // already resolving — ignore further taps
    const next = { ...answers, [id]: has };
    setAnswers(next);
    // Resolve only once every piece has been answered, so "either" lets the user
    // confirm both. Pause briefly first so the button's color change registers.
    if (options.every((o) => o in next)) {
      const yesIds = options.filter((o) => next[o] === true);
      timerRef.current = setTimeout(() => onConfirm(yesIds), RESOLVE_DELAY);
    }
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        backgroundImage: DIM_OVERLAY,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
        zIndex: 10,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="equip-title"
        style={{
          position: "relative",
          width: "100%",
          maxWidth: "340px",
          background: "#fffdf9",
          color: "#3a352e",
          borderRadius: "16px",
          padding: "24px 24px 22px",
          boxShadow: "0 18px 48px rgba(40,30,20,0.25)",
          fontFamily: "'DM Sans', sans-serif",
        }}
      >
        <p
          id="equip-title"
          style={{ margin: "0 0 16px", fontSize: "15px", lineHeight: 1.5, color: "#3a352e" }}
        >
          For <strong style={{ fontWeight: 600 }}>{node.name}</strong>, do you have access{" "}
          <span style={{ whiteSpace: "nowrap" }}>to{tail}</span>
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {options.map((id) => {
            const a = answers[id];
            return (
              <div
                key={id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "10px",
                  padding: "10px 12px",
                  borderRadius: "10px",
                  border: "1px solid #e8e2d8",
                  background: "#fff",
                }}
              >
                <span style={{ fontSize: "14px", fontWeight: 600, color: "#3a352e", minWidth: 0 }}>
                  {EQUIPMENT_NAME[id]}
                </span>
                <div style={{ display: "flex", gap: "6px", flexShrink: 0 }}>
                  <button type="button" className="press" onClick={() => answer(id, true)} style={pill("yes", a)}>
                    Yes
                  </button>
                  <button type="button" className="press" onClick={() => answer(id, false)} style={pill("no", a)}>
                    Not yet
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// `answer` is this piece's answer so far: true (Yes), false (Not yet), or
// undefined. Yes is the app's green primary button; once answered, the chosen
// button stays lit and the other fades back so the choice reads at a glance.
function pill(kind, answer) {
  const base = {
    padding: "6px 12px",
    borderRadius: "8px",
    fontFamily: "'DM Sans', sans-serif",
    fontSize: "13px",
    cursor: "pointer",
    transition: "opacity 0.2s ease, background 0.2s ease, box-shadow 0.2s ease",
  };
  if (kind === "yes") {
    return {
      ...base,
      border: "none",
      padding: "7px 13px",
      background: answer === true ? BRAND : BRAND_GRADIENT,
      color: "#fff",
      fontWeight: 700,
      letterSpacing: "0.3px",
      boxShadow: answer === true
        ? `inset 0 1px 3px rgba(0,0,0,0.25)`
        : `0 2px 6px ${fade(BRAND, 0.35)}, inset 0 1px 0 rgba(255,255,255,0.18)`,
      opacity: answer === false ? 0.45 : 1,
    };
  }
  return answer === false
    ? { ...base, fontWeight: 600, border: "1px solid #d8d1c5", background: "#ece8e1", color: "#5a5248" }
    : { ...base, fontWeight: 600, border: "1px solid #e0dacf", background: "#fff", color: "#8a8276", opacity: answer === true ? 0.45 : 1 };
}
