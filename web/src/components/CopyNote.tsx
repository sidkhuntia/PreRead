import { useEffect, useId, useRef, useState } from "react";
import { copyText } from "../briefNote";

type State = "idle" | "copied" | "failed";

/**
 * "Copy scouting note": copies the given plain text only on an explicit click. Success is announced to screen
 * readers. When the clipboard is unavailable or refuses, the note is shown as selectable text instead.
 */
export function CopyNote({ text, label = "Copy scouting note" }: { text: string; label?: string }) {
  const [state, setState] = useState<State>("idle");
  const area = useRef<HTMLTextAreaElement>(null);
  const hintId = useId();

  useEffect(() => setState("idle"), [text]);
  useEffect(() => {
    if (state === "failed") {
      area.current?.focus();
      area.current?.select();
    }
  }, [state]);
  useEffect(() => {
    if (state !== "copied") return;
    const t = window.setTimeout(() => setState("idle"), 4000);
    return () => window.clearTimeout(t);
  }, [state]);

  return (
    <div className="copy-note">
      <button
        type="button"
        className="btn-primary"
        onClick={async () => setState(await copyText(text))}
      >
        {label}
      </button>
      <span className="copy-status" role="status" aria-live="polite">
        {state === "copied" ? "Scouting note copied." : ""}
      </span>
      {state === "failed" && (
        <div className="copy-fallback">
          <p id={hintId}>Copying did not work here. Select the text below and copy it yourself.</p>
          <textarea ref={area} readOnly rows={7} value={text} aria-label="Scouting note text" aria-describedby={hintId} onFocus={(e) => e.currentTarget.select()} />
        </div>
      )}
    </div>
  );
}
