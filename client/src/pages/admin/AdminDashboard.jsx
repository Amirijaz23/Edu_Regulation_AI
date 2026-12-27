import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  Activity, AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Database,
  Download, FileText, MessageSquareText, RefreshCw, Search, ShieldCheck, UserPlus, Users, Trash2,
} from "lucide-react";
import { toast } from "react-toastify";
import AdminLayout from "../../components/admin/AdminLayout";
import StatCard from "../../components/admin/StatCard";
import KnowledgeUpload from "../../components/admin/KnowledgeUpload";
import api from "../../api";

export default function AdminDashboard({ user, logout }) {
  const location = useLocation();
  const page = location.pathname.replace(/^\/admin\/?/, "") || "overview";
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [adminConversations, setAdminConversations] = useState([]);
  const [conversationSearch, setConversationSearch] = useState("");
  const [conversationPage, setConversationPage] = useState(1);
  const [conversationPages, setConversationPages] = useState(1);
  const [conversationCount, setConversationCount] = useState(0);
  const [conversationsLoading, setConversationsLoading] = useState(false);
  const [exportingConversations, setExportingConversations] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [userStatus, setUserStatus] = useState("all");
  const [documentSearch, setDocumentSearch] = useState("");
  const [documentStatus, setDocumentStatus] = useState("all");
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [admins, setAdmins] = useState([]);
  const [adminForm, setAdminForm] = useState({ username: "", email: "", password: "", first_name: "" });
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const refreshInFlight = useRef(false);
  const hasPendingIndexing = documents.some((document) =>
    ["queued", "processing"].includes(document.indexing_status)
  );

  async function loadDocuments() {
    try {
      const { data } = await api.get("/admin/knowledge/");
      setDocuments(data.results || data);
    } catch (error) {
      console.error("Could not refresh knowledge documents", error);
    }
  }

  async function refreshDashboard(showToast = false) {
    if (refreshInFlight.current) return;
    refreshInFlight.current = true;
    setRefreshing(true);
    try {
      const [statsResponse, usersResponse, documentsResponse] = await Promise.all([
        api.get("/admin/stats/"),
        api.get("/admin/users/"),
        api.get("/admin/knowledge/"),
      ]);
      setStats(statsResponse.data);
      setUsers(usersResponse.data.results || usersResponse.data);
      setDocuments(documentsResponse.data.results || documentsResponse.data);
      setLastUpdated(new Date());
      if (showToast) toast.success("Dashboard refreshed.");
    } catch (error) {
      console.error("Could not refresh the admin dashboard", error);
      toast.error("Could not refresh all dashboard data.");
    } finally {
      refreshInFlight.current = false;
      setRefreshing(false);
    }
  }

  useEffect(() => {
    refreshDashboard();
  }, []);

  useEffect(() => {
    if (page !== "conversations") return undefined;
    let active = true;
    setConversationsLoading(true);
    api.get("/admin/conversations/", {
      params: { page: conversationPage, search: conversationSearch },
    })
      .then(({ data }) => {
        if (!active) return;
        setAdminConversations(data.results);
        setConversationCount(data.count);
        setConversationPages(Math.max(1, Math.ceil(data.count / 20)));
      })
      .catch((error) => {
        if (!active) return;
        console.error("Could not load admin conversation history", error);
        toast.error("Could not load conversation history.");
      })
      .finally(() => {
        if (active) setConversationsLoading(false);
      });
    return () => { active = false; };
  }, [conversationPage, conversationSearch, page]);

  useEffect(() => {
    if (page !== "administrators" || !user.is_root_admin) return undefined;
    let active = true;
    api.get("/admin/administrators/")
      .then(({ data }) => { if (active) setAdmins(data); })
      .catch((error) => {
        if (active) {
          console.error("Could not load administrator accounts", error);
          toast.error("Could not load administrator accounts.");
        }
      });
    return () => { active = false; };
  }, [page, user.is_root_admin]);

  useEffect(() => {
    if (!hasPendingIndexing) return undefined;
    const interval = window.setInterval(loadDocuments, 2500);
    return () => window.clearInterval(interval);
  }, [hasPendingIndexing]);

  async function toggleActive(id, is_active) {
    try {
      await api.patch(`/admin/users/${id}/`, { is_active: !is_active });
      setUsers((rows) => rows.map((row) => row.id === id ? { ...row, is_active: !is_active } : row));
      toast.success(is_active ? "User account disabled." : "User account enabled.");
    } catch (error) {
      console.error("Could not update user status", error);
      toast.error("Could not update the user account.");
    }
  }

  async function deleteUser(row) {
    if (!window.confirm(`Permanently delete ${row.username} and their saved chat history? This cannot be undone.`)) return;
    try {
      await api.delete(`/admin/users/${row.id}/`);
      setUsers((rows) => rows.filter((userRow) => userRow.id !== row.id));
      toast.success("User and saved history deleted.");
    } catch (error) {
      console.error("Could not delete user account", error);
      toast.error("Could not delete the user account.");
    }
  }

  async function createAdmin(event) {
    event.preventDefault();
    setCreatingAdmin(true);
    try {
      const { data } = await api.post("/admin/administrators/", adminForm);
      setAdmins((rows) => [data, ...rows]);
      setAdminForm({ username: "", email: "", password: "", first_name: "" });
      toast.success("Administrator account created.");
    } catch (error) {
      console.error("Could not create administrator account", error);
      toast.error(Object.values(error.response?.data || {}).flat().join(" ") || "Could not create administrator account.");
    } finally {
      setCreatingAdmin(false);
    }
  }

  async function removeAdmin(row) {
    if (!window.confirm(`Remove administrator access for ${row.username}? Their account and history will remain.`)) return;
    try {
      await api.delete(`/admin/administrators/${row.id}/`);
      setAdmins((rows) => rows.filter((admin) => admin.id !== row.id));
      toast.success("Administrator access removed.");
    } catch (error) {
      console.error("Could not remove administrator access", error);
      toast.error("Could not remove administrator access.");
    }
  }

  async function removeDocument(id) {
    if (!window.confirm("Remove this document and its indexed chunks? This cannot be undone.")) return;
    try {
      await api.delete(`/admin/knowledge/${id}/`);
      setDocuments((rows) => rows.filter((row) => row.id !== id));
      toast.success("Document and indexed chunks removed.");
    } catch (error) {
      console.error("Could not delete knowledge document", error);
      toast.error("Could not remove the document.");
    }
  }

  async function exportConversations() {
    setExportingConversations(true);
    try {
      const { data } = await api.get("/admin/conversations/export/", {
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url;
      link.download = "edureg-conversations.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success("Conversation export downloaded.");
    } catch (error) {
      console.error("Could not export conversation history", error);
      toast.error("Could not export conversation history.");
    } finally {
      setExportingConversations(false);
    }
  }

  const filteredUsers = useMemo(() => {
    const search = userSearch.trim().toLowerCase();
    return users.filter((row) => {
      const matchesSearch = !search || [row.username, row.email, row.first_name, row.last_name]
        .some((value) => value?.toLowerCase().includes(search));
      const matchesStatus = userStatus === "all"
        || (userStatus === "active" ? row.is_active : !row.is_active);
      return matchesSearch && matchesStatus;
    });
  }, [users, userSearch, userStatus]);

  const filteredDocuments = useMemo(() => {
    const search = documentSearch.trim().toLowerCase();
    return documents.filter((row) => {
      const matchesSearch = !search || [row.title, row.source, row.category]
        .some((value) => value?.toLowerCase().includes(search));
      return matchesSearch && (documentStatus === "all" || row.indexing_status === documentStatus);
    });
  }, [documents, documentSearch, documentStatus]);

  const activeUsers = users.filter((row) => row.is_active).length;
  const indexedDocuments = documents.filter((row) => row.indexing_status === "indexed").length;
  const pendingDocuments = documents.filter((row) =>
    ["queued", "processing"].includes(row.indexing_status)
  ).length;
  const failedDocuments = documents.filter((row) => row.indexing_status === "failed").length;
  const cards = [
    ["totalUsers", "Registered users", Users],
    [activeUsers, "Active accounts", CheckCircle2],
    ["totalQueries", "Questions asked", MessageSquareText],
    [indexedDocuments, "Indexed documents", Database],
    [pendingDocuments, "Indexing in progress", Activity],
    [failedDocuments, "Documents needing attention", AlertTriangle],
  ];

  return (
    <AdminLayout user={user} logout={logout} compact>
      <div className="admin-layout">
        <aside className="admin-sidebar">
          <p className="eyebrow">WORKSPACE</p>
          <NavLink to="/admin" end className={({ isActive }) => isActive ? "active" : ""}><Activity size={17} /> Overview</NavLink>
          <NavLink to="/admin/users" className={({ isActive }) => isActive ? "active" : ""}><Users size={17} /> User accounts</NavLink>
          <NavLink to="/admin/knowledge" className={({ isActive }) => isActive ? "active" : ""}><Database size={17} /> Knowledge base</NavLink>
          <NavLink to="/admin/conversations" className={({ isActive }) => isActive ? "active" : ""}><MessageSquareText size={17} /> Conversations</NavLink>
          {user.is_root_admin && <NavLink to="/admin/administrators" className={({ isActive }) => isActive ? "active" : ""}><ShieldCheck size={17} /> Administrators</NavLink>}
        </aside>
        <section className="admin-content">
          {page === "overview" && <section id="overview" className="admin-overview">
            <div className="dashboard-heading">
              <div>
                <p className="eyebrow">SYSTEM OVERVIEW</p>
                <h1>Administrator dashboard</h1>
                <p className="admin-subtitle">
                  Manage accounts, review indexing and keep the knowledge base current.
                </p>
              </div>
              <div className="admin-refresh">
                {lastUpdated && <small>Updated {lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</small>}
                <button className="secondary-button" type="button" disabled={refreshing} onClick={() => refreshDashboard(true)}>
                  <RefreshCw size={16} className={refreshing ? "loading-spinner" : ""} />
                  {refreshing ? "Refreshing" : "Refresh"}
                </button>
              </div>
            </div>
            <div className="stats-grid admin-stats">
              {cards.map(([value, label, Icon]) => (
                <StatCard key={label} icon={Icon} label={label} value={typeof value === "string" ? stats?.[value] : value} />
              ))}
            </div>
            <section className="data-card admin-activity-card" id="activity">
              <div className="card-heading">
                <div><h2>Recent questions</h2><small>Latest activity across the advisor</small></div>
                <span>{stats?.recentQueries?.length || 0} recent</span>
              </div>
              {!stats?.recentQueries?.length
                ? <p className="empty">No questions have been asked yet.</p>
                : stats.recentQueries.map((query) => (
                  <article className="admin-activity-row" key={query.id}>
                    <span className="activity-icon"><MessageSquareText size={16} /></span>
                    <div><b>{query.text}</b><small>{query.council || "All councils"} · {new Date(query.created_at).toLocaleString()}</small></div>
                    <span className={`admin-status ${query.response ? "status-active" : "status-queued"}`}>
                      {query.response ? "Answered" : "Pending"}
                    </span>
                  </article>
                ))}
            </section>
          </section>
          }

          {(page === "users" || page === "knowledge") && <div className="admin-grid">
            {page === "users" && <section className="data-card admin-data-card" id="users">
              <div className="card-heading">
                <div><h2>User accounts</h2><small>Manage access and account status</small></div>
                <span>{filteredUsers.length} / {users.length}</span>
              </div>
              <div className="admin-card-tools admin-user-tools">
                <label className="admin-search"><Search size={16} /><input value={userSearch} onChange={(event) => setUserSearch(event.target.value)} placeholder="Search name or email" /></label>
                <select aria-label="Filter by account status" value={userStatus} onChange={(event) => setUserStatus(event.target.value)}>
                  <option value="all">All statuses</option><option value="active">Active</option><option value="disabled">Disabled</option>
                </select>
              </div>
              {filteredUsers.length === 0
                ? <p className="empty">{users.length ? "No accounts match these filters." : "No users found."}</p>
                : filteredUsers.map((row) => (
                  <article className="admin-row" key={row.id}>
                    <div className="admin-user-identity">
                      <b>{row.first_name || row.username}{row.last_name ? ` ${row.last_name}` : ""}</b>
                      <small>{row.email || row.username}</small>
                      <span className={`admin-status ${row.is_active ? "status-active" : "status-disabled"}`}>
                        {row.is_active ? "Active" : "Disabled"}
                      </span>
                    </div>
                    <button className={row.is_active ? "danger-link" : "success-link"} onClick={() => toggleActive(row.id, row.is_active)}>
                      {row.is_active ? "Disable" : "Enable"}
                    </button>
                    <button className="danger-link" onClick={() => deleteUser(row)}><Trash2 size={15} /> Delete</button>
                  </article>
                ))}
            </section>

            }
            {page === "knowledge" && <section className="data-card admin-data-card" id="knowledge">
              <div className="card-heading">
                <div><h2>Knowledge base</h2><small>Upload, index and manage source documents</small></div>
                <span>{filteredDocuments.length} documents</span>
              </div>
              <KnowledgeUpload onUploaded={(document) => setDocuments((rows) => [document, ...rows.filter((row) => row.id !== document.id)])} />
              <div className="admin-card-tools admin-document-tools">
                <label className="admin-search"><Search size={16} /><input value={documentSearch} onChange={(event) => setDocumentSearch(event.target.value)} placeholder="Search title, council or source" /></label>
                <select aria-label="Filter documents by indexing status" value={documentStatus} onChange={(event) => setDocumentStatus(event.target.value)}>
                  <option value="all">All indexing states</option>
                  <option value="queued">Queued</option><option value="processing">Processing</option>
                  <option value="failed">Failed</option><option value="indexed">Indexed</option>
                </select>
              </div>
              {filteredDocuments.length === 0
                ? <p className="empty">{documents.length
                  ? "No documents match this filter."
                  : "No documents uploaded."}</p>
                : filteredDocuments.map((row) => (
                  <article className="admin-row" key={row.id}>
                    <div className="admin-document-identity">
                      <b><FileText size={15} /> {row.title}</b>
                      <small>{row.category} · {row.source || "No source label"}</small>
                      <span className={`admin-status status-${row.indexing_status}`}>
                        {row.indexing_status.replace("_", " ")}
                        {row.indexing_status === "indexed" ? ` · ${row.indexed_chunks} chunks` : ""}
                      </span>
                      {row.indexing_error && <small className="error-text">{row.indexing_error}</small>}
                      {row.content && (
                        <details className="document-content-detail">
                          <summary>View saved pasted text</summary>
                          <pre>{row.content}</pre>
                        </details>
                      )}
                    </div>
                    <button className="danger-link" onClick={() => removeDocument(row.id)}>Remove</button>
                  </article>
                ))}
            </section>
            }
          </div>}

          {page === "conversations" && <section className="data-card admin-activity-card admin-conversations-card" id="conversations">
            <div className="card-heading admin-conversations-heading">
              <div><h2>Full conversations</h2><small>Private user chat transcripts, visible to administrators only</small></div>
              <button
                className="secondary-button"
                type="button"
                disabled={exportingConversations}
                onClick={exportConversations}
              >
                <Download size={16} />
                {exportingConversations ? "Exporting..." : "Export CSV"}
              </button>
            </div>
            <div className="admin-card-tools">
              <label className="admin-search">
                <Search size={16} />
                <input
                  value={conversationSearch}
                  onChange={(event) => {
                    setConversationSearch(event.target.value);
                    setConversationPage(1);
                  }}
                  placeholder="Search username, title, or message"
                  aria-label="Search conversations"
                />
              </label>
              <span className="admin-conversation-count">{conversationCount} conversations</span>
            </div>
            {conversationsLoading
              ? <p className="empty">Loading conversations...</p>
              : adminConversations.length === 0
                ? <p className="empty">No conversations found.</p>
                : adminConversations.map((conversation) => (
                  <details className="admin-conversation" key={conversation.id}>
                    <summary>
                      <span>
                        <b>{conversation.title}</b>
                        <small>{conversation.username} · {conversation.queries.length} message{conversation.queries.length === 1 ? "" : "s"}</small>
                      </span>
                      <time dateTime={conversation.updated_at}>
                        {new Date(conversation.updated_at).toLocaleString()}
                      </time>
                    </summary>
                    <div className="admin-transcript">
                      {conversation.queries.map((query) => (
                        <article className="admin-transcript-turn" key={query.id}>
                          <div><strong>Question</strong><p>{query.text}</p></div>
                          <div><strong>Answer</strong><p>{query.answer || "No answer recorded."}</p></div>
                        </article>
                      ))}
                    </div>
                  </details>
                ))}
            <div className="admin-pagination">
              <button
                className="secondary-button"
                type="button"
                disabled={conversationPage <= 1 || conversationsLoading}
                onClick={() => setConversationPage((page) => page - 1)}
              >
                <ChevronLeft size={16} /> Previous
              </button>
              <span>Page {conversationPage} of {conversationPages}</span>
              <button
                className="secondary-button"
                type="button"
                disabled={conversationPage >= conversationPages || conversationsLoading}
                onClick={() => setConversationPage((page) => page + 1)}
              >
                Next <ChevronRight size={16} />
              </button>
            </div>
          </section>
          }

          {page === "administrators" && user.is_root_admin && <section className="data-card admin-data-card admin-admins-card">
            <div className="card-heading">
              <div><h2>Administrator access</h2><small>Create administrator accounts or revoke access without deleting their history.</small></div>
              <span>{admins.length} admins</span>
            </div>
            <form className="admin-create-form" onSubmit={createAdmin}>
              <label>Full name<input value={adminForm.first_name} onChange={(event) => setAdminForm({ ...adminForm, first_name: event.target.value })} /></label>
              <label>Username<input required value={adminForm.username} onChange={(event) => setAdminForm({ ...adminForm, username: event.target.value })} /></label>
              <label>Email<input required type="email" value={adminForm.email} onChange={(event) => setAdminForm({ ...adminForm, email: event.target.value })} /></label>
              <label>Initial password<input required type="password" autoComplete="new-password" value={adminForm.password} onChange={(event) => setAdminForm({ ...adminForm, password: event.target.value })} /></label>
              <button className="primary-button" type="submit" disabled={creatingAdmin}><UserPlus size={16} />{creatingAdmin ? "Creating..." : "Add administrator"}</button>
            </form>
            {admins.length === 0
              ? <p className="empty">No additional administrators.</p>
              : admins.map((admin) => (
                <article className="admin-row" key={admin.id}>
                  <div><b>{admin.first_name || admin.username}</b><small>{admin.email}</small></div>
                  <button className="danger-link" onClick={() => removeAdmin(admin)}>Remove admin access</button>
                </article>
              ))}
          </section>}
        </section>
      </div>
    </AdminLayout>
  );
}
