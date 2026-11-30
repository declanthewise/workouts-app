import { fade, STOP, STOP_GRADIENT } from "../theme";
import Modal, { primaryButton, secondaryButton } from "./Modal";

// Guard against a stray tap on Stop workout mid-session. Keep going leaves
// the session running.
export default function StopConfirm({ open, onKeep, onStop }) {
  return (
    <Modal open={open} title="Stop this workout" mark="?">
      <p style={{ margin: "0 0 18px", fontSize: "14px", lineHeight: 1.5, color: "#5a5248" }}>
        Your progress in this session won't be saved.
      </p>
      <div style={{ display: "flex", gap: "8px" }}>
        <button type="button" onClick={onKeep} className="press" style={secondaryButton}>
          Keep going
        </button>
        <button type="button" onClick={onStop} className="press" style={primaryButton(STOP_GRADIENT, fade(STOP, 0.35))}>
          Stop
        </button>
      </div>
    </Modal>
  );
}
