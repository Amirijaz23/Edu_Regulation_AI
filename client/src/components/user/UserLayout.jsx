import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, LayoutDashboard, LogOut, Settings, ShieldCheck } from "lucide-react";
import UserAvatar from "./UserAvatar";

export default function UserLayout({ user, logout, children, compact = false }) {
  const [profileOpen, setProfileOpen] = useState(false);
  const profileMenuRef = useRef(null);

  useEffect(() => {
    if (!profileOpen) return undefined;
    function closeOnOutsideClick(event) {
      if (!profileMenuRef.current?.contains(event.target)) setProfileOpen(false);
    }
    function closeOnEscape(event) {
      if (event.key === "Escape") setProfileOpen(false);
    }
    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [profileOpen]);

  return (
    <div className={compact ? "app-shell compact min-h-screen bg-paper text-ink" : "app-shell min-h-screen bg-paper text-ink"}>
      <header className="topbar">
        <Link className="brand" to="/">
          <span className="brand-mark"><ShieldCheck size={22} /></span>
          <span>EduReg <b>AI Advisor</b></span>
        </Link>
        <nav>
          {user ? (
            <div className="profile-menu-wrap" ref={profileMenuRef}>
              <button
                type="button"
                className="profile-nav"
                aria-haspopup="menu"
                aria-expanded={profileOpen}
                onClick={() => setProfileOpen((open) => !open)}
              >
                <UserAvatar user={user} />
                <span>Profile</span>
                <ChevronDown size={15} />
              </button>
              {profileOpen && (
                <div className="profile-dropdown" role="menu">
                  <Link role="menuitem" to="/dashboard" onClick={() => setProfileOpen(false)}>
                    <LayoutDashboard size={16} /> My Dashboard
                  </Link>
                  <Link role="menuitem" to="/profile" onClick={() => setProfileOpen(false)}>
                    <Settings size={16} /> Profile settings
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileOpen(false);
                      logout();
                    }}
                  >
                    <LogOut size={16} /> Sign out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <><Link to="/login">Login</Link><Link className="nav-button" to="/register">Register</Link></>
          )}
        </nav>
      </header>
      <main>{children}</main>
    </div>
  );
}
