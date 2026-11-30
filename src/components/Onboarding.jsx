import { useEffect } from "react";
import { BRAND_GRADIENT } from "../theme";
import { GearChecklist } from "./MyGym";

// First-launch screen: before anything else, ask what gear the user has so
// the rows open on the right progressions. Uses My Gym's checklist; checks
// apply live. Usage tips are on the About page.
export default function Onboarding({ open, owned, onToggle, onClose }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(40,30,20,0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px 16px",
        zIndex: 20,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        style={{
          position: "relative",
          width: "100%",
          maxWidth: "380px",
          maxHeight: "calc(100dvh - 48px)",
          display: "flex",
          flexDirection: "column",
          background: "#fffdf9",
          color: "#3a352e",
          borderRadius: "16px",
          boxShadow: "0 18px 48px rgba(40,30,20,0.25)",
          fontFamily: "'DM Sans', sans-serif",
          overflow: "hidden",
        }}
      >
        <div style={{ overflowY: "auto", padding: "24px 20px 8px", minHeight: 0 }}>
          <h2
            id="onboarding-title"
            style={{
              fontFamily: "'Fraunces', serif",
              fontSize: "25px",
              fontWeight: 600,
              margin: "0 0 14px",
              color: "#3a352e",
            }}
          >
            Welcome to Homebody<span style={{ color: "#b1794a" }}>!</span>
          </h2>
          <p style={{ margin: "0 0 10px", fontSize: "15px", color: "#3a352e" }}>
            What equipment do you have?
          </p>
          <GearChecklist owned={owned} onToggle={onToggle} />
          <p style={{ margin: "12px 0 0", fontSize: "12.5px", lineHeight: 1.5, color: "#7a7264" }}>
            Moves that need gear will be grayed out. Tap{" "}
            <strong style={{ fontWeight: 600 }}>+</strong> to add gear for that move later, or use{" "}
            <strong style={{ fontWeight: 600 }}>My Gym</strong>.
          </p>
        </div>
        <div style={{ padding: "12px 20px 18px", borderTop: "1px solid #f1ebe0" }}>
          <button
            type="button"
            onClick={onClose}
            className="press"
            style={{
              display: "block",
              width: "100%",
              padding: "12px 16px",
              border: "none",
              borderRadius: "10px",
              background: BRAND_GRADIENT,
              color: "#fff",
              fontFamily: "'DM Sans', sans-serif",
              fontSize: "14px",
              fontWeight: 700,
              letterSpacing: "0.3px",
              cursor: "pointer",
              boxShadow: "0 2px 8px rgba(111,145,97,0.35), inset 0 1px 0 rgba(255,255,255,0.18)",
            }}
          >
            Get started
          </button>
        </div>
      </div>
    </div>
  );
}
