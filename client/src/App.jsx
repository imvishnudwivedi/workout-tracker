import { useEffect, useState } from "react";
import { api } from "./api.js";
import { AuthForm } from "./AuthForm.jsx";
import { Workouts } from "./Workouts.jsx";

export function App() {
  // undefined while checking the session, null when logged out
  const [user, setUser] = useState();
  const [error, setError] = useState("");

  useEffect(() => {
    api("GET", "/user/me").then(setUser, (err) => {
      if (err.status !== 401) setError(err.message);
      setUser(null);
    });
  }, []);

  async function logout() {
    try {
      await api("POST", "/user/logout");
      setError("");
      setUser(null);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <header>
        <h1>Workout tracker</h1>
        {user && (
          <div className="account">
            <span>{user.email}</span>
            <button type="button" className="quiet" onClick={logout}>Log out</button>
          </div>
        )}
      </header>
      <main>
        {error && <p role="alert" className="error">{error}</p>}
        {user && <Workouts onSessionEnd={() => setUser(null)} />}
        {user === null && <AuthForm onLogin={(u) => { setError(""); setUser(u); }} />}
      </main>
    </>
  );
}
