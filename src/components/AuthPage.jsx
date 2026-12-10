import React, { useState } from "react";
import "./AuthPage.css";
import { useAuth } from "../context/AuthContext";
import { WarningCircle, CheckCircle, Eye, EyeSlash } from "@phosphor-icons/react";

// Google "G" as an <img>: inline SVG beside button text breaks text colour on older iPad Safari.
const GOOGLE_G =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>'
  );

export default function AuthPage({ onBackToLanding, onSuccessLogin }) {
  const { 
    loginWithEmail, 
    registerWithEmail, 
    loginWithGoogle, 
    enterDemoMode,
    rememberedEmail
  } = useAuth();

  const [isSignUp, setIsSignUp] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState(rememberedEmail);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(!!rememberedEmail);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const handleEmailAuth = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (!email || !password) {
      setError("Please fill in both email and password.");
      return;
    }

    if (isSignUp) {
      if (password.length < 6) {
        setError("Password must be at least 6 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }

    setLoading(true);
    try {
      let authUser = null;
      if (isSignUp) {
        const storeNameClean = displayName?.trim() || "My Store";
        localStorage.setItem("elypos_store_name", storeNameClean);
        localStorage.removeItem("elypos_setup_done");
        authUser = await registerWithEmail(email, password, storeNameClean);
        if (authUser?.uid) {
          localStorage.removeItem(`elypos_setup_done_${authUser.uid}`);
        }
        setSuccessMsg("Account created successfully!");
        if (onSuccessLogin) onSuccessLogin({ isSignUp: true, storeName: storeNameClean, user: authUser });
      } else {
        authUser = await loginWithEmail(email, password, rememberMe);
        if (onSuccessLogin) onSuccessLogin({ isSignUp: false, user: authUser });
      }
    } catch (err) {
      console.error("Auth error:", err);
      let message = "Authentication failed. Please try again.";
      if (err.code === "auth/invalid-credential" || err.code === "auth/wrong-password" || err.code === "auth/user-not-found") {
        message = "Invalid email or password.";
      } else if (err.code === "auth/email-already-in-use") {
        message = "This email is already registered. Try signing in.";
      } else if (err.code === "auth/weak-password") {
        message = "Password is too weak. Must be at least 6 characters.";
      } else if (err.code === "auth/invalid-email") {
        message = "Please enter a valid email address.";
      } else if (err.code === "auth/too-many-requests") {
        message = "Too many failed attempts. Please wait a moment and try again.";
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError("");
    setLoading(true);
    try {
      const googleUser = await loginWithGoogle();
      if (onSuccessLogin) onSuccessLogin({ isSignUp: false, user: googleUser });
    } catch (err) {
      console.error("Google sign-in error:", err);
      if (err.code !== "auth/popup-closed-by-user") {
        setError("Google sign-in was cancelled or failed.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDemoAccess = () => {
    enterDemoMode();
    if (onSuccessLogin) onSuccessLogin();
  };

  const handleToggleSignUp = (signUpMode) => {
    setIsSignUp(signUpMode);
    setEmail("");
    setPassword("");
    setConfirmPassword("");
    setDisplayName("");
    setError("");
    setSuccessMsg("");
  };

  return (
    <div className="auth-page">
      <header className="auth-topbar">
        <button type="button" className="auth-back" onClick={onBackToLanding}>
          <span aria-hidden="true">‹</span> ELY.pos
        </button>
      </header>

      <main className="auth-main">
        <div className="auth-card">
          <img src="/landing-logo.png" alt="" className="auth-logo" width="56" height="56" />
          <h1 className="auth-title">{isSignUp ? "Create your store account" : "Sign in to ELY.pos"}</h1>
          <p className="auth-subtitle">
            {isSignUp
              ? "Set up your register, catalog and deliveries in a few minutes."
              : "Pick up where you left off at the counter."}
          </p>

          <div className="auth-segment" role="tablist" aria-label="Account">
            <span className={`auth-segment-thumb${isSignUp ? " is-right" : ""}`} aria-hidden="true" />
            <button
              type="button"
              role="tab"
              aria-selected={!isSignUp}
              className={!isSignUp ? "is-active" : ""}
              onClick={() => handleToggleSignUp(false)}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isSignUp}
              className={isSignUp ? "is-active" : ""}
              onClick={() => handleToggleSignUp(true)}
            >
              Create account
            </button>
          </div>

          {error && (
            <div className="auth-alert is-error" role="alert">
              <WarningCircle size={18} weight="fill" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="auth-alert is-success" role="status">
              <CheckCircle size={18} weight="fill" />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleEmailAuth} className="auth-form" noValidate>
            <div className="auth-fields">
              {isSignUp && (
                <div className="auth-field">
                  <input
                    id="auth-store"
                    type="text"
                    placeholder=" "
                    autoComplete="organization"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                  />
                  <label htmlFor="auth-store">Store name</label>
                </div>
              )}

              <div className="auth-field">
                <input
                  id="auth-email"
                  type="email"
                  placeholder=" "
                  autoComplete="email"
                  inputMode="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <label htmlFor="auth-email">Email</label>
              </div>

              <div className="auth-field has-toggle">
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  placeholder=" "
                  autoComplete={isSignUp ? "new-password" : "current-password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <label htmlFor="auth-password">Password</label>
                <button
                  type="button"
                  className="auth-eye"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeSlash size={20} /> : <Eye size={20} />}
                </button>
              </div>

              {isSignUp && (
                <div className="auth-field">
                  <input
                    id="auth-confirm"
                    type={showPassword ? "text" : "password"}
                    placeholder=" "
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                  <label htmlFor="auth-confirm">Confirm password</label>
                </div>
              )}
            </div>

            {isSignUp ? (
              <p className="auth-hint">Use at least 6 characters.</p>
            ) : (
              <label className="auth-remember">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <span>Remember me on this device</span>
              </label>
            )}

            <button type="submit" className="auth-primary" disabled={loading}>
              {loading ? "Please wait…" : isSignUp ? "Create account" : "Sign in"}
            </button>
          </form>

          <div className="auth-or">
            <span>or</span>
          </div>

          <button type="button" className="auth-google" onClick={handleGoogleSignIn} disabled={loading}>
            <img src={GOOGLE_G} alt="" width="18" height="18" />
            <span>Continue with Google</span>
          </button>
        </div>

        <p className="auth-demo">
          Just looking?{" "}
          <button type="button" onClick={handleDemoAccess}>
            Try the demo <span aria-hidden="true">›</span>
          </button>
        </p>
      </main>
    </div>
  );
}
