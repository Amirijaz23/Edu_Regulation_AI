import { useEffect, useState } from "react";
import { Clock3, MessageSquareText, Settings } from "lucide-react";
import { Link } from "react-router-dom";
import UserLayout from "../../components/user/UserLayout";
import api from "../../api";

export default function UserDashboard({ user, logout }) {
  const [history, setHistory] = useState([]);
  useEffect(() => { api.get("/history/").then(({data}) => setHistory(data)).catch((error) => console.error("Could not load query history", error)); }, []);
  return (
    <UserLayout user={user} logout={logout}>
      <div className="dashboard-page">
        <div className="dashboard-heading"><div><p className="eyebrow">USER DASHBOARD</p><h1>Welcome, {user.first_name || user.username}</h1></div><div className="dashboard-actions"><Link className="secondary-button" to="/profile"><Settings size={17} /> Profile settings</Link><Link className="primary-button" to="/chat">New chat</Link></div></div>
        <div className="stats-grid"><article><MessageSquareText /><span>Queries</span><strong>{history.length}</strong></article><article><Clock3 /><span>Recent activity</span><strong>{history.length ? new Date(history[0].created_at).toLocaleDateString() : "None"}</strong></article><article><Settings /><span>Account</span><strong>{user.email ? "Profile set" : "Add email"}</strong></article></div>
        <section className="data-card"><div className="card-heading"><h2>Recent questions</h2><span>{history.length} total</span></div>
          {history.length === 0 ? <p className="empty">No questions submitted yet.</p> : history.map((item) => <article className="history-row" key={item.id}><div><b>{item.text}</b><small>{new Date(item.created_at).toLocaleString()}</small></div>{item.council && <span className="tag">{item.council}</span>}</article>)}
        </section>
      </div>
    </UserLayout>
  );
}
