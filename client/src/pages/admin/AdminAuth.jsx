import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, LockKeyhole, ShieldCheck, UserRound } from "lucide-react";
import { toast } from "react-toastify";
import api from "../../api";

export default function AdminAuth({ setUser }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  async function submit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const { data } = await api.post("/auth/login/", { username, password });
      localStorage.setItem("access", data.access);
      localStorage.setItem("refresh", data.refresh);
      const response = await api.get("/auth/me/");
      if (response.data.role !== "admin" && !response.data.is_root_admin) {
        localStorage.removeItem("access");
        localStorage.removeItem("refresh");
        throw new Error("This account does not have administrator access.");
      }
      setUser(response.data);
      toast.success("Administrator signed in.");
      navigate("/admin");
    } catch (err) {
      const message = err.response?.data?.detail || err.message || "Unable to sign in.";
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <section className="auth-panel auth-panel-admin">
        <Link className="auth-panel-brand" to="/">
          <span className="brand-mark"><ShieldCheck size={22} /></span>
          <span>EduReg <b>Administration</b></span>
        </Link>
        <div className="auth-panel-copy">
          <p className="eyebrow">ADMIN WORKSPACE</p>
          <h1>Keep the knowledge base useful and up to date.</h1>
          <p>Manage accounts and add regulatory documents for future searches.</p>
        </div>
        <p className="auth-panel-foot">Authorized administrators only</p>
      </section>
      <main className="auth-main">
        <form className="auth-card" onSubmit={submit}>
          <div className="auth-form-icon"><ShieldCheck size={20} /></div>
          <p className="eyebrow">SECURE ACCESS</p>
          <h2>Administrator sign in</h2>
          <p className="auth-description">Sign in with your administrator account to continue.</p>
          <label className="auth-field">
            Username
            <span className="auth-input-wrap"><UserRound size={17} /><input required autoComplete="username" placeholder="Enter your username" value={username} onChange={(event) => setUsername(event.target.value)} /></span>
          </label>
          <label className="auth-field">
            Password
            <span className="auth-input-wrap"><LockKeyhole size={17} /><input required type="password" autoComplete="current-password" placeholder="Enter your password" value={password} onChange={(event) => setPassword(event.target.value)} /></span>
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="primary-button auth-submit" type="submit" disabled={submitting}>
            {submitting ? "Please wait..." : "Sign in"}
            {!submitting && <ArrowRight size={17} />}
          </button>
          <p className="auth-switch"><Link to="/login">Return to user sign in</Link></p>
        </form>
      </main>
    </div>
  );
}
