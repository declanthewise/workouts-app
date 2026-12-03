import { useId } from "react";
import { DIM_OVERLAY } from "../theme";

// Shared dialog shell: dimmed overlay + centered card. Deliberately no
// overlay-tap or Escape dismissal — these dialogs (warm-up, complete, stop
// confirm) close only through their own buttons. `title` renders as the Fraunces heading (with the brand's
// terracotta mark appended via `mark`, e.g. "." or "?").
export default function Modal({ open, title, mark, maxWidth = 320, children }) {
  const titleId = useId();

  if (!open) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundImage: DIM_OVERLAY,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
        zIndex: 20,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={{
          width: "100%",
          maxWidth: `${maxWidth}px`,
          maxHeight: "100%",
          overflowY: "auto",
          boxSizing: "border-box",
          background: "#fffdf9",
          color: "#3a352e",
          borderRadius: "16px",
          padding: "24px 24px 20px",
          boxShadow: "0 18px 48px rgba(40,30,20,0.25)",
          fontFamily: "'DM Sans', sans-serif",
        }}
      >
        <h2
          id={titleId}
          style={{
            fontFamily: "'Fraunces', serif",
            fontSize: "20px",
            fontWeight: 600,
            margin: "0 0 8px",
            color: "#3a352e",
          }}
        >
          {title}
          {mark && <span style={{ color: "#b1794a" }}>{mark}</span>}
        </h2>
        {children}
      </div>
    </div>
  );
}

// Button styles shared by the dialogs: a quiet outlined secondary and a
// filled primary (pass the gradient + shadow color).
export const secondaryButton = {
  flex: 1,
  padding: "11px 12px",
  borderRadius: "10px",
  border: "1px solid #e0dacf",
  background: "#fff",
  color: "#5a5248",
  fontFamily: "'DM Sans', sans-serif",
  fontSize: "14px",
  fontWeight: 600,
  cursor: "pointer",
};

export const primaryButton = (gradient, shadow) => ({
  flex: 1,
  padding: "11px 12px",
  borderRadius: "10px",
  border: "none",
  background: gradient,
  color: "#fff",
  fontFamily: "'DM Sans', sans-serif",
  fontSize: "14px",
  fontWeight: 700,
  letterSpacing: "0.3px",
  cursor: "pointer",
  boxShadow: `0 2px 8px ${shadow}, inset 0 1px 0 rgba(255,255,255,0.18)`,
});
