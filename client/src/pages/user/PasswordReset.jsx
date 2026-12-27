import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowRight, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { toast } from "react-toastify";
import api from "../../api";

export default function PasswordReset() {
  const { uid, token } = useParams();
  const navigate = useNavigate();
  const confirming = Boolean(uid && token);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState("email");
  const [resetToken, setResetToken] = useState("");

  async function submit(event) {
    event.preventDefault();
    if ((confirming || step === "password") && password !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      if (confirming) {
        await api.post(`/auth/password-reset/${uid}/${token}/`, { password });
        toast.success("Your password has been reset.");
        navigate("/login");
      } else if (step === "email") {
        await api.post("/auth/password-reset/", { email });
        setStep("verify");
      } else if (step === "verify") {
        const { data } = await api.post("/auth/password-reset/verify/", {
          email,
          code,
        });
        setResetToken(data.reset_token);
        setStep("password");
      } else {
        await api.post("/auth/password-reset/complete/", {
          reset_token: resetToken,
          new_password: password,
          confirm_password: confirmPassword,
        });
        toast.success("Your password has been reset.");
        navigate("/login");
      }
    } catch (error) {
      const detail = error.response?.data;
      const message = detail?.detail || Object.values(detail || {}).flat().join(" ") || "Could not reset your password.";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page auth-reset-page">
      <main className="auth-main">
        <form className="auth-card" onSubmit={submit}>
          <div className="auth-form-icon">{confirming ? <LockKeyhole size={20} /> : <ShieldCheck size={20} />}</div>
          <p className="eyebrow">ACCOUNT RECOVERY</p>
          <h2>
            {confirming
              ? "Choose a new password"
              : step === "verify"
                ? "Verify your email"
                : step === "password"
                  ? "Set a new password"
                  : "Forgot your password?"}
          </h2>
          <p className="auth-description">
            {confirming
              ? "Set and confirm a new password for your EduReg account."
              : step === "verify"
                ? `Enter the 6-digit code sent to ${email}. If it does not arrive, check spam or ask the administrator to verify email delivery settings.`
                : step === "password"
                  ? "Code verified. Create and confirm your new password."
                  : "Enter your account email. If it matches an active account, we will send a verification code. Check spam if it does not arrive."}
          </p>
          {!confirming && step === "email" && (
            <label className="auth-field">
              Email address
              <span className="auth-input-wrap">
                <Mail size={17} />
                <input
                  required
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                />
              </span>
            </label>
          )}
          {!confirming && step === "verify" && (
            <label className="auth-field">
              Verification code
              <span className="auth-input-wrap">
                <ShieldCheck size={17} />
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="6-digit code"
                />
              </span>
            </label>
          )}
          {(confirming || step === "password") && (
            <>
              <label className="auth-field">
                New password
                <span className="auth-input-wrap">
                  <LockKeyhole size={17} />
                  <input
                    required
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Enter a new password"
                  />
                </span>
              </label>
              <label className="auth-field">
                Confirm new password
                <span className="auth-input-wrap">
                  <LockKeyhole size={17} />
                  <input
                    required
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="Enter your new password again"
                  />
                </span>
              </label>
            </>
          )}
          {!confirming && (
            <button className="primary-button auth-submit" type="submit" disabled={submitting}>
              {submitting
                ? "Please wait..."
                : step === "email"
                  ? "Send verification code"
                  : step === "verify"
                    ? "Verify code"
                    : "Update password"}
              {!submitting && <ArrowRight size={17} />}
            </button>
          )}
          {!confirming && step !== "email" && (
            <button
              className="text-button auth-back-button"
              type="button"
              onClick={() => {
                setStep(step === "password" ? "verify" : "email");
                setResetToken("");
                setPassword("");
                setConfirmPassword("");
              }}
            >
              {step === "password" ? "Back to verification code" : "Use a different email"}
            </button>
          )}
          {confirming && (
            <button className="primary-button auth-submit" type="submit" disabled={submitting}>
              {submitting ? "Please wait..." : "Reset password"}
              {!submitting && <ArrowRight size={17} />}
            </button>
          )}
          <p className="auth-switch"><Link to="/login">Back to sign in</Link></p>
        </form>
      </main>
    </div>
  );
}
