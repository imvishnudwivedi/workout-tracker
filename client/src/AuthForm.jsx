import { useState } from "react";
import { api } from "./api.js";

export function AuthForm({ onLogin }) {
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    const { email, password } = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError("");
    try {
      onLogin(await api("POST", isNew ? "/user/signup" : "/user/login", { email, password }));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form className="panel auth" onSubmit={submit}>
      <h2>{isNew ? "Create an account" : "Log in"}</h2>
      <label>Email<input name="email" type="email" required autoComplete="email" /></label>
      <label>
        Password
        <input name="password" type="password" required minLength={isNew ? 8 : undefined} autoComplete={isNew ? "new-password" : "current-password"} />
        {isNew && <small>At least 8 characters</small>}
      </label>
      {error && <p role="alert" className="error">{error}</p>}
      <button disabled={busy}>{isNew ? "Create account" : "Log in"}</button>
      <button type="button" className="quiet" onClick={() => { setIsNew(!isNew); setError(""); }}>
        {isNew ? "I already have an account" : "Create an account instead"}
      </button>
    </form>
  );
}
