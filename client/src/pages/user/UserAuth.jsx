import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, LockKeyhole, ShieldCheck, UserRound } from "lucide-react";
import { toast } from "react-toastify";
import api from "../../api";

export default function UserAuth({ mode, setUser }) {
  const register = mode === "register";
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: "", email: "", password: "", first_name: "" });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (register) await api.post("/auth/register/", form);
      const { data } = await api.post("/auth/login/", { username: form.username, password: form.password });
      localStorage.setItem("access", data.access);
      localStorage.setItem("refresh", data.refresh);
      const me = await api.get("/auth/me/");
      setUser(me.data);
      toast.success(register ? "Your account is ready." : "Welcome back.");
      if (me.data.role === "admin" || me.data.is_root_admin) navigate("/admin");
      else navigate("/chat");
    } catch (err) {
      const message = err.response?.data?.detail || Object.values(err.response?.data || {}).flat().join(" ") || "Unable to continue.";
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }
  return (
    <div className="auth-page">
      <section className="auth-panel">
        <Link className="auth-panel-brand" to="/">
          <span className="brand-mark"><ShieldCheck size={22} /></span>
          <span>EduReg <b>AI Advisor</b></span>
        </Link>
        <div className="auth-panel-copy">
          <p className="eyebrow">REGULATORY GUIDANCE</p>
          <h1>Clarity for your next step in higher education.</h1>
          <p>Find practical guidance grounded in the regulations and policies available to EduReg.</p>
        </div>
        <p className="auth-panel-foot">For Pakistan's higher education community</p>
      </section>
      <main className="auth-main">
        <form className="auth-card" onSubmit={handleSubmit}>
          <div className="auth-form-icon"><UserRound size={20} /></div>
          <p className="eyebrow">{register ? "GET STARTED" : "WELCOME BACK"}</p>
          <h2>{register ? "Create your account" : "Sign in to EduReg"}</h2>
          <p className="auth-description">{register ? "Create an account to keep your conversations in one place." : "Continue to your saved conversations and guidance."}</p>
          {register && <label className="auth-field">Full name<input autoComplete="name" value={form.first_name} onChange={(e) => setForm({...form, first_name: e.target.value})} placeholder="Your name" /></label>}
          <label className="auth-field">
            {register ? "Username" : "Email or username"}
            <span className="auth-input-wrap"><UserRound size={17} /><input required autoComplete={register ? "username" : "username"} value={form.username} onChange={(e) => setForm({...form, username: e.target.value})} placeholder={register ? "Choose a username" : "Enter your email or username"} /></span>
          </label>
          {register && <label className="auth-field">Email address<input required type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({...form, email: e.target.value})} placeholder="you@example.com" /></label>}
          <label className="auth-field">
            Password
            <span className="auth-input-wrap"><LockKeyhole size={17} /><input required type="password" autoComplete={register ? "new-password" : "current-password"} value={form.password} onChange={(e) => setForm({...form, password: e.target.value})} placeholder="Enter your password" /></span>
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="primary-button auth-submit" type="submit" disabled={submitting}>
            {submitting ? "Please wait..." : register ? "Create account" : "Sign in"}
            {!submitting && <ArrowRight size={17} />}
          </button>
          {!register && <p className="auth-forgot-link"><Link to="/password-reset">Forgot your password?</Link></p>}
          <p className="auth-switch">{register ? "Already have an account?" : "New to EduReg?"} <Link to={register ? "/login" : "/register"}>{register ? "Sign in" : "Create an account"}</Link></p>
          {!register && <p className="auth-admin-link"><Link to="/admin/login">Administrator sign in</Link></p>}
        </form>
      </main>
    </div>
  );
}
