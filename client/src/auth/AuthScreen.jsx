import { useState } from "react";
import { supabase } from "../lib/supabase";
import { checkLeakedPassword, leakedPasswordMessage } from "../lib/passwordCheck";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;

function checkForm(mode, { name, email, password, confirm }) {
  if (mode === "signup" && name.trim().length < 2) return "Please enter your full name.";
  if (!EMAIL_PATTERN.test(email.trim())) return "Please enter a valid email address.";
  if (mode === "reset") return null;
  if (password.length < MIN_PASSWORD) return `Password must be at least ${MIN_PASSWORD} characters.`;
  if (mode === "signup" && password !== confirm) return "The two passwords don't match.";
  return null;
}

/* Sign in, create an account, or ask for a password reset email. */
export default function AuthScreen() {
  const [mode, setMode] = useState("signin");
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const update = (field) => (event) => setForm({ ...form, [field]: event.target.value });

  const switchMode = (next) => {
    setMode(next);
    setError("");
    setNotice("");
  };

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");

    const problem = checkForm(mode, form);
    if (problem) {
      setError(problem);
      return;
    }

    setBusy(true);
    const email = form.email.trim().toLowerCase();

    try {
      if (mode === "signin") {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password: form.password });
        if (signInError) throw signInError;
      } else if (mode === "signup") {
        const leak = await checkLeakedPassword(form.password);
        if (leak.leaked) {
          setError(leakedPasswordMessage(leak.count));
          return;
        }
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password: form.password,
          options: { data: { name: form.name.trim() }, emailRedirectTo: window.location.origin },
        });
        if (signUpError) throw signUpError;
        if (!data.session) {
          setNotice("Check your email and click the link to confirm your account. Then sign in here.");
          setMode("signin");
        }
      } else {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin,
        });
        if (resetError) throw resetError;
        setNotice("If that email has an account, a reset link is on its way.");
      }
    } catch (authError) {
      setError(authError.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const titles = {
    signin: "Sign in to CivicPulse",
    signup: "Create your CivicPulse account",
    reset: "Reset your password",
  };

  return (
    <div className="cp-auth-page">
      <form className="cp-auth-card" onSubmit={submit} noValidate>
        <div className="cp-brand">
          <div className="cp-brand-mark">CP</div>
          <div>
            <strong>CivicPulse</strong>
            <span>Report it. Track it. See it fixed.</span>
          </div>
        </div>

        <h1>{titles[mode]}</h1>

        {mode === "signup" && (
          <label className="cp-field">
            <span>Full name</span>
            <input value={form.name} onChange={update("name")} autoComplete="name" maxLength={80} required />
          </label>
        )}

        <label className="cp-field">
          <span>Email</span>
          <input type="email" value={form.email} onChange={update("email")} autoComplete="email" required />
        </label>

        {mode !== "reset" && (
          <label className="cp-field">
            <span>Password</span>
            <input
              type="password"
              value={form.password}
              onChange={update("password")}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              minLength={MIN_PASSWORD}
              required
            />
          </label>
        )}

        {mode === "signup" && (
          <label className="cp-field">
            <span>Confirm password</span>
            <input type="password" value={form.confirm} onChange={update("confirm")} autoComplete="new-password" required />
          </label>
        )}

        {error && <p className="cp-alert cp-alert-error" role="alert">{error}</p>}
        {notice && <p className="cp-alert cp-alert-ok" role="status">{notice}</p>}

        <button type="submit" className="cp-button cp-button-wide" disabled={busy}>
          {busy ? "Please wait…" : mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
        </button>

        <div className="cp-auth-links">
          {mode !== "signin" && <button type="button" onClick={() => switchMode("signin")}>I already have an account</button>}
          {mode !== "signup" && <button type="button" onClick={() => switchMode("signup")}>Create an account</button>}
          {mode === "signin" && <button type="button" onClick={() => switchMode("reset")}>Forgot password?</button>}
        </div>

        <p className="cp-auth-footnote">
          New accounts are citizen accounts. Officers and admins are set up by an administrator.
          New passwords are checked against known data leaks. Your password never leaves this device.
        </p>
      </form>
    </div>
  );
}

/* Shown after someone opens the password reset link from their email. */
export function NewPasswordScreen({ onDone }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    if (password.length < MIN_PASSWORD) {
      setError(`Password must be at least ${MIN_PASSWORD} characters.`);
      return;
    }
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setBusy(true);
    const leak = await checkLeakedPassword(password);
    if (leak.leaked) {
      setBusy(false);
      setError(leakedPasswordMessage(leak.count));
      return;
    }
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    onDone();
  };

  return (
    <div className="cp-auth-page">
      <form className="cp-auth-card" onSubmit={submit} noValidate>
        <h1>Choose a new password</h1>
        <label className="cp-field">
          <span>New password</span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
        </label>
        <label className="cp-field">
          <span>Confirm new password</span>
          <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
        </label>
        {error && <p className="cp-alert cp-alert-error" role="alert">{error}</p>}
        <button type="submit" className="cp-button cp-button-wide" disabled={busy}>
          {busy ? "Saving…" : "Save new password"}
        </button>
      </form>
    </div>
  );
}
