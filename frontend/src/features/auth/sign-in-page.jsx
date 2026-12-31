import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { login } from "../../shared/http/client";
import { Icon } from "../../shared/ui/primitives";
export function SignInPage({ mode, message, onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  async function submit(e) {
    e.preventDefault();
    await signIn(email, password);
  }
  async function signIn(email, password) {
    setBusy(true);
    setError("");
    try {
      onLogin(await login(email, password));
      navigate("/overview", { replace: true });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-layout">
      <section className="login-story">
        <Link className="brand" to="/">
          <span className="brand-mark">
            <Icon name="box" size={26} />
          </span>
          stockroom<span className="brand-period">.</span>
        </Link>
        <div className="login-story-copy">
          <span className="eyebrow">A little order. A lot of possibility.</span>
          <h1>
            Make room
            <br />
            for what’s next.
          </h1>
          <p>
            Your products, purchases and sales.
            <br />
            One clear picture of your business.
          </p>
          <div className="story-art" aria-hidden="true">
            <div className="art-shelf" />
            <div className="art-box tall" />
            <div className="art-box short" />
            <div className="art-ring" />
            <div className="art-leaf" />
          </div>
        </div>
        <div className="story-footer">
          Thoughtful tools for everyday business.
          <span>Built to keep you moving.</span>
        </div>
      </section>
      <section className="login-form-side">
        <div className="login-form-wrap">
          <span className="eyebrow">Everything in its place</span>
          <h2>Welcome to your stockroom.</h2>
          <p>Sign in to get a little clarity.</p>
          {message && <div className="notice">{message}</div>}
          {error && (
            <div className="notice danger" role="alert">
              {error}
            </div>
          )}
          <form onSubmit={submit}>
            <label className="field">
              <span>Email address</span>
              <input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@yourbusiness.com"
                required
              />
            </label>
            <label className="field">
              <span>Password</span>
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Your password"
                required
              />
            </label>
            <button
              className="btn primary login-button"
              disabled={busy || mode === "deferred" || mode === "unavailable"}
            >
              {busy ? "Signing in…" : "Sign in"}
              <Icon name="arrow" size={18} />
            </button>
          </form>
          <p className="login-help">
            Need access or a password reset? Contact your administrator.
          </p>
          {mode === "demo" && (
            <div className="demo-accounts">
              <strong>Explore the sample workspace</strong>
              <p>
                Temporary sample data. Password: <code>Stockroom2026!</code>
              </p>
              <div>
                {["admin", "manager", "clerk"].map((role) => (
                  <button
                    className="btn small"
                    key={role}
                    disabled={busy}
                    onClick={() => {
                      setEmail(role + "@stockroom.demo");
                      setPassword("Stockroom2026!");
                      signIn(role + "@stockroom.demo", "Stockroom2026!");
                    }}
                  >
                    Use {role} demo
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="login-foot">
            <Icon name="check" size={15} />
            Staff access · Your business records stay protected
          </div>
        </div>
      </section>
    </main>
  );
}
