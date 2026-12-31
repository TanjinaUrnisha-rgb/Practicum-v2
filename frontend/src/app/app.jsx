import { useEffect, useState } from "react";
import { Route, Routes } from "react-router-dom";
import { restoreSession, sessionExpired } from "../shared/http/client";
import { Icon } from "../shared/ui/primitives";
import { WorkspaceProvider } from "./workspace-provider";
import { SignInPage } from "../features/auth/sign-in-page";
import { PrintDocumentPage } from "../features/documents/print-document-page";
import { AppLayout } from "./app-layout";
export function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState({
    mode: "deferred",
  });
  useEffect(() => {
    sessionExpired(() => setUser(null));
    let active = true;
    Promise.all([
      fetch("/api/v1/status")
        .then((r) => r.json())
        .then((r) => {
          if (active) setStatus(r.data);
        })
        .catch(() => {
          if (active)
            setStatus({
              mode: "unavailable",
              message:
                "The API is unavailable. Start the application servers and try again.",
            });
        }),
      restoreSession()
        .then((s) => {
          if (active) setUser(s.user);
        })
        .catch(() => {}),
    ]).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);
  if (loading)
    return (
      <div className="loading-screen">
        <div className="brand-mark">
          <Icon name="box" size={30} />
        </div>
        <div className="spinner" />
        <p>Opening your stockroom…</p>
      </div>
    );
  if (!user)
    return (
      <SignInPage
        mode={status.mode}
        message={status.message}
        onLogin={setUser}
      />
    );
  return (
    <WorkspaceProvider user={user}>
      {status.mode === "demo" && (
        <div className="demo-banner">
          <span className="status-dot" />
          Sample-data demonstration · Changes reset when the API restarts · No
          real payments
        </div>
      )}
      <Routes>
        <Route path="/print/:id" element={<PrintDocumentPage />} />
        <Route
          path="*"
          element={<AppLayout onLogout={() => setUser(null)} />}
        />
      </Routes>
    </WorkspaceProvider>
  );
}
