import { fade, BRAND, BRAND_GRADIENT } from "../theme";
import Modal, { primaryButton } from "./Modal";

// Shown once every set is logged. Done ends the session and restores the rows.
export default function WorkoutComplete({ open, onEnd }) {
  return (
    <Modal open={open} title="Workout complete" mark=".">
      <p style={{ margin: "0 0 18px", fontSize: "14px", lineHeight: 1.5, color: "#5a5248" }}>
        Nice work. Cool down with a few minutes of easy mobility.
      </p>
      <div style={{ display: "flex" }}>
        <button type="button" onClick={onEnd} className="press" style={primaryButton(BRAND_GRADIENT, fade(BRAND, 0.35))}>
          Done
        </button>
      </div>
    </Modal>
  );
}
