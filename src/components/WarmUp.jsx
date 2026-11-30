import { fade, BRAND, BRAND_GRADIENT } from "../theme";
import Modal, { primaryButton, secondaryButton } from "./Modal";

// A quick reminder shown when Start workout is tapped. Its Start button
// begins the session; Cancel backs out with nothing started.
export default function WarmUp({ open, onStart, onCancel }) {
  return (
    <Modal open={open} title="Warm up first" mark=".">
      <p style={{ margin: "0 0 18px", fontSize: "14px", lineHeight: 1.5, color: "#5a5248" }}>
        Take 5–10 minutes to loosen up your joints and get your muscles warm before you start.
      </p>
      <div style={{ display: "flex", gap: "8px" }}>
        <button type="button" onClick={onCancel} className="press" style={secondaryButton}>
          Cancel
        </button>
        <button type="button" onClick={onStart} className="press" style={primaryButton(BRAND_GRADIENT, fade(BRAND, 0.35))}>
          Start
        </button>
      </div>
    </Modal>
  );
}
