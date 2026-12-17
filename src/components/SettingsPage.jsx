import React, { useState } from "react";
import ButtonIcon from "./common/ButtonIcon";
import ReceiptTemplateEditor from "./ReceiptTemplateEditor";
import { isDeliverySoundOn, playDeliveryChime, setDeliverySoundOn } from "../utils/deliveryChime";
import "./SettingsPage.css";

function SettingsPage({
  storeName,
  storeType,
  onUpdateStoreIdentity,
  receiptConfig,
  onUpdateReceiptConfig,
  isDemoMode,
  user,
  onRerunWizard,
  onStartFullTour,
  onReload,
  onSignOut
}) {
  const [draftName, setDraftName] = useState(null);
  const [soundOn, setSoundOn] = useState(isDeliverySoundOn);
  const [draftType, setDraftType] = useState(null);
  const [saveStatus, setSaveStatus] = useState("idle");
  const name = draftName ?? storeName;
  const type = draftType ?? storeType;
  const isSaving = saveStatus === "saving";
  const canSave = name.trim() && type.trim() &&
    (name.trim() !== storeName || type.trim() !== storeType);

  const handleSaveIdentity = async (event) => {
    event.preventDefault();
    if (!canSave || isSaving) return;

    setSaveStatus("saving");
    try {
      await onUpdateStoreIdentity(name.trim(), type.trim());
      setDraftName(null);
      setDraftType(null);
      setSaveStatus("saved");
    } catch (error) {
      console.error("Store identity save failed:", error);
      setSaveStatus("error");
    }
  };

  const avatarLetter = (user?.email?.[0] || user?.displayName?.[0] || "G").toUpperCase();

  return (
    <div className="settings-page">
      {/* ─── 1. STORE IDENTITY ─── */}
      <section className="settings-section">
        <h3 className="settings-section-title">Store Identity</h3>
        <form className="settings-card settings-identity-form" onSubmit={handleSaveIdentity}>
          <div className="settings-row">
            <label htmlFor="settings-store-name">Store Name</label>
            <input
              id="settings-store-name"
              type="text"
              className="settings-input-field"
              value={name}
              onChange={(e) => {
                setDraftName(e.target.value);
                setSaveStatus("idle");
              }}
              required
              disabled={isSaving}
            />
          </div>

          <div className="settings-row">
            <label htmlFor="settings-store-type">Store Type</label>
            <input
              id="settings-store-type"
              type="text"
              className="settings-input-field"
              value={type}
              onChange={(e) => {
                setDraftType(e.target.value);
                setSaveStatus("idle");
              }}
              required
              disabled={isSaving}
            />
          </div>
          <div className="settings-identity-actions">
            {saveStatus === "saved" && <span className="settings-identity-saved" role="status">Changes saved</span>}
            {saveStatus === "error" && <span className="settings-identity-error" role="alert">Couldn’t save changes. Try again.</span>}
            <button className="settings-identity-save" type="submit" disabled={!canSave || isSaving}>
              {isSaving ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </form>
      </section>

      {/* ─── 2. RECEIPT TEMPLATE ─── */}
      <section className="settings-section">
        <h3 className="settings-section-title">Receipt Template</h3>
        <div className="settings-card receipt-settings-card">
          <ReceiptTemplateEditor
            receiptConfig={receiptConfig}
            storeName={storeName}
            onSave={onUpdateReceiptConfig}
          />
        </div>
      </section>

      {/* ─── 3. ACCOUNT ─── */}
      <section className="settings-section">
        <h3 className="settings-section-title">Account</h3>
        <div className="settings-card">
          <div className="settings-row account-profile-row">
            <div className="account-avatar-circle">
              {avatarLetter}
            </div>
            <div className="account-details">
              <span className="account-name">
                {isDemoMode ? "Demo Mode" : (user?.displayName || "Store User")}
              </span>
              <span className="account-email">
                {isDemoMode ? "Guest Sandbox" : (user?.email || "No email provided")}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ─── 4. ONBOARDING ─── */}
      <section className="settings-section">
        <h3 className="settings-section-title">Onboarding & Tutorials</h3>
        <div className="settings-card settings-actions-card">
          <button
            type="button"
            className="settings-btn"
            onClick={onRerunWizard}
          >
            <ButtonIcon name="arrowClockwise" size={16} color="#1e293b" />
            <span>Re-run Setup Wizard</span>
          </button>
          <button
            type="button"
            className="settings-btn"
            onClick={onStartFullTour}
          >
            <ButtonIcon name="compass" size={16} color="#1e293b" />
            <span>Take Full Guided Tour</span>
          </button>
        </div>
      </section>

      {/* ─── DELIVERY SOUND ─── */}
      <section className="settings-section">
        <h3 className="settings-section-title">Delivery Sound</h3>
        <div className="settings-card settings-actions-card">
          <div className="settings-row settings-sound-row">
            <div className="settings-sound-copy">
              <strong id="delivery-sound-label">Chime on rider updates</strong>
              <span>Plays on this iPad when a rider marks a stop delivered or back to pending, while the app is open.</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={soundOn}
              aria-labelledby="delivery-sound-label"
              className={`settings-switch ${soundOn ? "is-on" : ""}`}
              onClick={() => {
                const next = !soundOn;
                setDeliverySoundOn(next);
                setSoundOn(next);
                if (next) playDeliveryChime("delivered", { force: true });
              }}
            >
              <span className="settings-switch-knob" aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            className="settings-btn"
            onClick={() => playDeliveryChime("delivered", { force: true })}
          >
            <ButtonIcon name="speakerHigh" size={16} color="#1e293b" />
            <span>Test sound</span>
          </button>
        </div>
      </section>

      {/* ─── 5. TERMINAL ─── */}
      <section className="settings-section">
        <h3 className="settings-section-title">Terminal Maintenance</h3>
        <div className="settings-card settings-actions-card">
          <button
            type="button"
            className="settings-btn"
            onClick={() => {
              if (onReload) {
                onReload();
              } else if (window.confirm("Reload the POS? Unsaved checkout items will be cleared.")) {
                window.location.reload();
              }
            }}
          >
            <ButtonIcon name="arrowsClockwise" size={16} color="#1e293b" />
            <span>Reload Terminal</span>
          </button>
        </div>
      </section>

      {/* ─── 6. DANGER ZONE ─── */}
      <section className="settings-section">
        <h3 className="settings-section-title text-danger">Danger Zone</h3>
        <div className="settings-card settings-actions-card">
          <button
            type="button"
            className="settings-btn settings-btn-danger"
            onClick={onSignOut}
          >
            <ButtonIcon name="signOut" size={16} color="#ef4444" />
            <span>{isDemoMode ? "Exit Demo" : "Sign Out"}</span>
          </button>
        </div>
      </section>
    </div>
  );
}

// Memoized: tabs stay mounted while hidden (TabPanel in App.jsx), so skip
// re-rendering when the register updates something this view doesn't use.
export default React.memo(SettingsPage);
