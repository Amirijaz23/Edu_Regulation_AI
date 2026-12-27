import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Save } from "lucide-react";
import { toast } from "react-toastify";
import UserLayout from "../../components/user/UserLayout";
import UserAvatar from "../../components/user/UserAvatar";
import api from "../../api";

export default function ProfileSettings({ user, setUser, logout }) {
  const [form, setForm] = useState({
    first_name: user.first_name || "",
    last_name: user.last_name || "",
    email: user.email || "",
    phone: user.phone || "",
    study_level: user.study_level || "",
    response_tone: user.response_tone || "",
  });
  const [saving, setSaving] = useState(false);

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function saveProfile(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.patch("/auth/profile/", form);
      setUser((current) => ({ ...current, ...data }));
      toast.success("Profile settings saved.");
    } catch (error) {
      const detail = error.response?.data;
      const message = detail?.detail || Object.values(detail || {}).flat().join(" ") || "Could not save your profile.";
      console.error("Could not save profile settings", error);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <UserLayout user={user} logout={logout}>
      <div className="profile-settings-page">
        <Link className="back-link" to="/chat"><ArrowLeft size={17} /> Back to your chats</Link>
        <section className="profile-card">
          <div className="profile-title">
            <UserAvatar user={user} size="large" className="profile-icon" />
            <div><p className="eyebrow">YOUR ACCOUNT</p><h1>Profile settings</h1></div>
          </div>
          <p className="profile-intro">Update the details associated with your EduReg account.</p>
          <form onSubmit={saveProfile}>
            <label>
              Username
              <input value={user.username} disabled />
              <small>Usernames cannot be changed here.</small>
            </label>
            <div className="profile-fields">
              <label>First name<input name="first_name" value={form.first_name} onChange={updateField} /></label>
              <label>Last name<input name="last_name" value={form.last_name} onChange={updateField} /></label>
            </div>
            <label>Email address<input name="email" type="email" value={form.email} onChange={updateField} /></label>
            <label>Phone number<input name="phone" type="tel" value={form.phone} onChange={updateField} /></label>
            <label>
              Study level
              <select name="study_level" value={form.study_level} onChange={updateField}>
                <option value="">Not specified</option>
                <option value="High school">High school</option>
                <option value="Undergraduate">Undergraduate</option>
                <option value="Graduate">Graduate</option>
                <option value="Postgraduate">Postgraduate</option>
                <option value="Professional">Professional</option>
              </select>
            </label>
            <label>
              Preferred response tone
              <select name="response_tone" value={form.response_tone} onChange={updateField}>
                <option value="">Default</option>
                <option value="Simple and friendly">Simple and friendly</option>
                <option value="Formal">Formal</option>
                <option value="Concise">Concise</option>
                <option value="Detailed">Detailed</option>
              </select>
            </label>
            <button className="primary-button" type="submit" disabled={saving}>
              <Save size={17} /> {saving ? "Saving..." : "Save changes"}
            </button>
          </form>
        </section>
      </div>
    </UserLayout>
  );
}
