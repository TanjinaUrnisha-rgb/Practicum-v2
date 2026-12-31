import { useState } from "react";
import { useApp } from "../../app/workspace-provider";
import { Field } from "../../shared/ui/primitives";
import { ImportPanel } from "./import-panel";
export function SettingsPage() {
  const { data, admin, mutate, notify } = useApp();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function saveBusinessDetails(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const form = new FormData(event.currentTarget);
      await mutate("/settings/business", "PUT", {
        revision: data.settings.revision,
        data: {
          name: form.get("name"),
          address: form.get("address"),
          phone: form.get("phone"),
          email: form.get("email"),
          defaultTaxBps: Math.round(Number(form.get("tax")) * 100),
        },
      });
      notify(
        "Business settings saved. New documents use the updated identity.",
      );
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  async function changePassword(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const form = new FormData(event.currentTarget);
      await mutate("/account/password", "POST", {
        currentPassword: form.get("currentPassword"),
        password: form.get("password"),
      });
      notify("Password changed. Sign in again using your new password.");
      window.location.assign("/login");
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">Set up for your way of working</div>
          <h1>{admin ? "Settings" : "Your account"}</h1>
          <p>Business details and sensible defaults, all in one place.</p>
        </div>
      </div>
      {error && (
        <div className="notice danger" role="alert">
          {error}
        </div>
      )}
      {admin && (
        <section className="panel settings-panel">
          <h2>Business identity</h2>
          <p>Issued invoices preserve a snapshot of these details.</p>
          <form onSubmit={saveBusinessDetails}>
            <div className="form-grid">
              <Field label="Business name">
                <input name="name" defaultValue={data.settings.name} required />
              </Field>
              <Field label="Contact email">
                <input
                  name="email"
                  type="email"
                  defaultValue={data.settings.email}
                />
              </Field>
              <Field label="Phone">
                <input name="phone" defaultValue={data.settings.phone} />
              </Field>
              <Field label="Default tax %">
                <input
                  name="tax"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  defaultValue={data.settings.defaultTaxBps / 100}
                  required
                />
              </Field>
              <div className="span-2">
                <Field label="Address">
                  <textarea
                    name="address"
                    defaultValue={data.settings.address}
                  />
                </Field>
              </div>
              <Field label="Currency">
                <input readOnly value="BDT · integer minor units" />
              </Field>
              <Field label="Display timezone">
                <input readOnly value="Asia/Dhaka · storage in UTC" />
              </Field>
            </div>
            <div className="form-actions">
              <button className="btn primary" disabled={busy}>
                Save business details
              </button>
            </div>
          </form>
        </section>
      )}
      <section className="panel settings-panel">
        <h2>Change password</h2>
        <p>Changing your password revokes your existing sessions.</p>
        <form onSubmit={changePassword}>
          <div className="form-grid">
            <Field label="Current password">
              <input
                name="currentPassword"
                type="password"
                autoComplete="current-password"
                required
              />
            </Field>
            <Field label="New password">
              <input
                name="password"
                type="password"
                minLength={12}
                autoComplete="new-password"
                required
              />
            </Field>
          </div>
          <div className="form-actions">
            <button className="btn" disabled={busy}>
              Change password
            </button>
          </div>
        </form>
      </section>
      {admin && <ImportPanel />}
    </>
  );
}
