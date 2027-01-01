import { useState } from "react";

export function WorkoutForm({ title, workout, submitLabel, onSave, onCancel }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const invalid = (name) => error?.fields?.includes(name) || undefined;

  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError(null);
    try {
      await onSave({ title: values.title, load: Number(values.load), reps: Number(values.reps) });
      if (!workout) {
        form.reset();
        form.elements.title.focus();
      }
    } catch (err) {
      setError(err);
    }
    setBusy(false);
  }

  return (
    <form className="panel" onSubmit={submit}>
      <h2>{title}</h2>
      <label>Exercise<input name="title" required maxLength={100} autoFocus={Boolean(workout)} defaultValue={workout?.title} aria-invalid={invalid("title")} /></label>
      <div className="pair">
        <label>Load (kg)<input name="load" type="number" required min="0" max="2000" step="any" inputMode="decimal" defaultValue={workout?.load} aria-invalid={invalid("load")} /></label>
        <label>Reps<input name="reps" type="number" required min="1" max="1000" inputMode="numeric" defaultValue={workout?.reps} aria-invalid={invalid("reps")} /></label>
      </div>
      {error && <p role="alert" className="error">{error.message}</p>}
      <div className="actions">
        <button disabled={busy}>{submitLabel}</button>
        {onCancel && <button type="button" className="quiet" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
