import { Link } from "react-router-dom";
import { LogOut, ShieldCheck } from "lucide-react";
import UserAvatar from "../user/UserAvatar";

export default function AdminLayout({ user, logout, children, compact = false }) {
  return (
    <div className={compact ? "app-shell compact min-h-screen bg-paper text-ink" : "app-shell min-h-screen bg-paper text-ink"}>
      <header className="topbar">
        <Link className="brand" to="/admin">
          <span className="brand-mark"><ShieldCheck size={22} /></span>
          <span>EduReg <b>Administration</b></span>
        </Link>
        <nav>
          {user && (
            <>
              <span className="admin-user-chip"><UserAvatar user={user} /> {user.first_name || user.username}</span>
              <button className="icon-button" onClick={logout} title="Sign out" aria-label="Sign out"><LogOut size={18} /></button>
            </>
          )}
        </nav>
      </header>
      <main>{children}</main>
    </div>
  );
}
