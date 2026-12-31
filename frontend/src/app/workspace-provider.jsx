import { createContext, useContext, useEffect, useRef, useState } from "react";
import { api } from "../shared/http/client";
const Context = createContext(null);
export function useApp() {
  const context = useContext(Context);
  if (!context) throw new Error("Workspace is not available");
  return context;
}
export function WorkspaceProvider({ user, children }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const keys = useRef(new Map());
  const refreshSequence = useRef(0);
  const notify = (message) => setToast(message);
  async function refresh() {
    const request = ++refreshSequence.current;
    try {
      const workspace = await api("/workspace");
      if (request === refreshSequence.current) {
        setData(workspace);
        setError("");
      }
    } catch (e) {
      if (request === refreshSequence.current) setError(e.message);
      throw e;
    }
  }
  useEffect(() => {
    refresh().catch(() => {});
    return () => {
      refreshSequence.current++;
    };
  }, [user.id]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 6000);
    return () => clearTimeout(id);
  }, [toast]);
  async function mutate(path, method, body) {
    const details =
      body instanceof File ? [body.name, body.size, body.lastModified] : body;
    const fingerprint = JSON.stringify([path, method, details]);
    let key = keys.current.get(fingerprint);
    if (!key) {
      key = crypto.randomUUID();
      keys.current.set(fingerprint, key);
    }
    const result = await api(path, method, body, key);
    keys.current.delete(fingerprint);
    try {
      await refresh();
    } catch {
      notify("Saved. Refresh the workspace to see the latest data.");
    }
    return result;
  }
  if (!data)
    return (
      <main className="loading-screen" aria-live="polite">
        {error ? (
          <>
            <h2>Workspace unavailable</h2>
            <p>{error}</p>
            <button
              className="btn primary"
              onClick={() => refresh().catch(() => {})}
            >
              Try again
            </button>
          </>
        ) : (
          <>
            <div className="spinner" />
            <p>Opening your stockroom…</p>
          </>
        )}
      </main>
    );
  return (
    <Context.Provider
      value={{
        data,
        user,
        manager: user.role !== "clerk",
        admin: user.role === "admin",
        refresh,
        mutate,
        notify,
      }}
    >
      {error && (
        <div className="workspace-error" role="alert">
          {error}
          <button onClick={() => refresh().catch(() => {})}>Refresh</button>
        </div>
      )}
      {children}
      {toast && (
        <div className="toast" role="status">
          {toast}
          <button
            aria-label="Dismiss notification"
            onClick={() => setToast("")}
          >
            ×
          </button>
        </div>
      )}
    </Context.Provider>
  );
}
