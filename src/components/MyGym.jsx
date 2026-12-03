import { EQUIPMENT } from "../data/equipment";
import { BRAND } from "../theme";

export default function MyGym({ owned, onToggle }) {
  return (
    <div style={{
      flex: 1,
      minHeight: 0,
      overflowY: "auto",
      padding: "calc(18px + var(--top-inset, 0px)) 18px 16px",
      fontFamily: "'DM Sans', sans-serif",
      color: "#3a352e",
    }}>
      <p style={{ margin: "0 0 18px", fontSize: "14px", lineHeight: 1.55, color: "#5a5248" }}>
        Tell Homebody what you own and it unlocks the movements that gear makes possible.
        Moves that need gear will be grayed out. Tap{" "}
        <strong style={{ fontWeight: 600 }}>+</strong> to add gear for that move.
      </p>
      <GearChecklist owned={owned} onToggle={onToggle} />
    </div>
  );
}

// The gear checklist — shared by My Gym and the first-launch onboarding.
export function GearChecklist({ owned, onToggle }) {
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      {EQUIPMENT.map((e) => (
        <CheckRow key={e.id} label={e.name} checked={owned.has(e.id)} onChange={() => onToggle(e.id)} />
      ))}
    </div>
  );
}

function CheckRow({ label, checked, onChange }) {
  return (
    <label style={{
      position: "relative",
      display: "flex",
      alignItems: "center",
      gap: "12px",
      padding: "10px 2px",
      fontSize: "14.5px",
      color: "#3a352e",
      cursor: "pointer",
      borderBottom: "1px solid #f1ebe0",
    }}>
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        style={{ position: "absolute", opacity: 0, pointerEvents: "none" }}
      />
      <span aria-hidden style={{
        flexShrink: 0,
        width: "20px",
        height: "20px",
        borderRadius: "6px",
        border: `1.5px solid ${checked ? BRAND : "#cfc7b8"}`,
        background: checked ? BRAND : "#fffdf9",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        transition: "background 0.15s ease, border-color 0.15s ease",
      }}>
        {checked && (
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M2.5 6.2l2.3 2.3 4.7-5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      {label}
    </label>
  );
}
