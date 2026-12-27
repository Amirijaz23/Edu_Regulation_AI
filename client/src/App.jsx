import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import api from "./api";
import HomePage from "./pages/user/HomePage";
import UserAuth from "./pages/user/UserAuth";
import ChatPage from "./pages/user/ChatPage";
import UserDashboard from "./pages/user/UserDashboard";
import ProfileSettings from "./pages/user/ProfileSettings";
import PasswordReset from "./pages/user/PasswordReset";
import AdminAuth from "./pages/admin/AdminAuth";
import AdminDashboard from "./pages/admin/AdminDashboard";

export function useSession() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const token = localStorage.getItem("access");
    if (!token) {
      setReady(true);
      return;
    }
    api.get("/auth/me/")
      .then(({ data }) => setUser(data))
      .catch(() => {
        localStorage.removeItem("access");
        localStorage.removeItem("refresh");
      })
      .finally(() => setReady(true));
  }, []);
  return [user, setUser, ready];
}

function Protected({ user, ready, admin = false, rootAdmin = false, children }) {
  if (!ready) return <div className="page-loading flex min-h-screen items-center justify-center bg-paper text-ink">Loading your workspace...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (admin && user.role !== "admin" && !user.is_root_admin) return <Navigate to="/dashboard" replace />;
  if (rootAdmin && !user.is_root_admin) return <Navigate to="/admin" replace />;
  return children;
}

export default function App() {
  const [user, setUser, ready] = useSession();
  const navigate = useNavigate();
  function logout() {
    localStorage.removeItem("access");
    localStorage.removeItem("refresh");
    setUser(null);
    navigate("/");
  }
  return (
    <>
      <Routes>
        <Route path="/" element={<HomePage user={user} logout={logout} />} />
        <Route path="/login" element={<UserAuth mode="login" setUser={setUser} />} />
        <Route path="/register" element={<UserAuth mode="register" setUser={setUser} />} />
        <Route path="/password-reset" element={<PasswordReset />} />
        <Route path="/password-reset/:uid/:token" element={<PasswordReset />} />
        <Route path="/admin/login" element={<AdminAuth setUser={setUser} />} />
        <Route path="/chat" element={<Protected user={user} ready={ready}><ChatPage user={user} logout={logout} /></Protected>} />
        <Route path="/dashboard" element={<Protected user={user} ready={ready}><UserDashboard user={user} logout={logout} /></Protected>} />
        <Route path="/profile" element={<Protected user={user} ready={ready}><ProfileSettings user={user} setUser={setUser} logout={logout} /></Protected>} />
        <Route path="/admin" element={<Protected user={user} ready={ready} admin><AdminDashboard user={user} logout={logout} /></Protected>} />
        <Route path="/admin/users" element={<Protected user={user} ready={ready} admin><AdminDashboard user={user} logout={logout} /></Protected>} />
        <Route path="/admin/knowledge" element={<Protected user={user} ready={ready} admin><AdminDashboard user={user} logout={logout} /></Protected>} />
        <Route path="/admin/conversations" element={<Protected user={user} ready={ready} admin><AdminDashboard user={user} logout={logout} /></Protected>} />
        <Route path="/admin/administrators" element={<Protected user={user} ready={ready} admin rootAdmin><AdminDashboard user={user} logout={logout} /></Protected>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <ToastContainer position="top-right" autoClose={3500} newestOnTop closeOnClick pauseOnFocusLoss />
    </>
  );
}
