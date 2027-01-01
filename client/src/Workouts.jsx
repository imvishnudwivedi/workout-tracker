import { useEffect, useState } from "react";
import { api } from "./api.js";
import { WorkoutForm } from "./WorkoutForm.jsx";

const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const key = (w) => w.title.toLowerCase();

// Heaviest load per exercise. The earlier workout keeps the mark on a tie.
function bestIds(workouts) {
  const best = new Map();
  for (const w of workouts) {
    if (!best.has(key(w)) || w.load >= best.get(key(w)).load) best.set(key(w), w);
  }
  return new Set([...best.values()].map((w) => w._id));
}

export function Workouts({ onSessionEnd }) {
  const [workouts, setWorkouts] = useState(null);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");

  // An expired session sends the user back to the login form.
  async function call(...args) {
    try {
      return await api(...args);
    } catch (err) {
      if (err.status === 401) onSessionEnd();
      throw err;
    }
  }

  useEffect(() => {
    call("GET", "/workouts").then(setWorkouts, (err) => setError(err.message));
  }, []);

  async function add(values) {
    const made = await call("POST", "/workouts", values);
    setWorkouts((list) => [made, ...(list ?? [])]);
  }
  async function change(id, values) {
    const saved = await call("PUT", `/workouts/${id}`, values);
    setWorkouts((list) => list.map((w) => (w._id === id ? saved : w)));
    setEditing(null);
  }
  async function remove(workout) {
    if (!window.confirm(`Delete ${workout.title}, ${workout.load} kg × ${workout.reps}?`)) return;
    setError("");
    try {
      await call("DELETE", `/workouts/${workout._id}`);
      setWorkouts((list) => list.filter((w) => w._id !== workout._id));
    } catch (err) {
      setError(err.message);
    }
  }

  const best = bestIds(workouts ?? []);

  return (
    <div className="columns">
      <WorkoutForm title="Add a workout" submitLabel="Add workout" onSave={add} />
      <section aria-labelledby="log">
        <h2 id="log">Your log</h2>
        {error && <p role="alert" className="error">{error}</p>}
        {workouts?.length === 0 && <p className="soft">Nothing logged yet. Your first workout will show up here.</p>}
        <ul>
          {workouts?.map((w) => (
            <li key={w._id}>
              {editing === w._id ? (
                <WorkoutForm title={`Edit ${w.title}`} workout={w} submitLabel="Save" onSave={(values) => change(w._id, values)} onCancel={() => setEditing(null)} />
              ) : (
                <article>
                  <div>
                    <h3>{w.title}</h3>
                    <p className="soft">{date.format(new Date(w.createdAt))}{best.has(w._id) && <strong className="best">Best load</strong>}</p>
                  </div>
                  <p className="numbers">{w.load} kg × {w.reps}</p>
                  <div className="actions">
                    <button type="button" className="quiet" aria-label={`Edit ${w.title}`} onClick={() => setEditing(w._id)}>Edit</button>
                    <button type="button" className="quiet" aria-label={`Delete ${w.title}`} onClick={() => remove(w)}>Delete</button>
                  </div>
                </article>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
