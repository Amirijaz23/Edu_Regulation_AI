import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Check, LogOut, MessageSquarePlus, MoreHorizontal, Pencil, Settings, ShieldCheck, Trash2, X,
} from "lucide-react";
import UserAvatar from "./UserAvatar";

function getGroupLabel(dateValue) {
  const date = new Date(dateValue);
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const daysAgo = Math.floor((startOfToday - startOfDate) / 86400000);
  if (daysAgo === 0) return "Today";
  if (daysAgo < 7) return "Previous 7 days";
  return "Older";
}

export default function ConversationSidebar({
  user,
  conversations,
  activeId,
  onSelect,
  onNewChat,
  onRename,
  onDelete,
  logout,
  open = false,
  onClose,
}) {
  const [menuId, setMenuId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editedTitle, setEditedTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const grouped = conversations.reduce((groups, conversation) => {
    const label = getGroupLabel(conversation.updated_at);
    groups[label] ||= [];
    groups[label].push(conversation);
    return groups;
  }, {});

  function beginRename(conversation) {
    setEditingId(conversation.id);
    setEditedTitle(conversation.title);
    setMenuId(null);
  }

  async function saveRename(conversation) {
    if (!editedTitle.trim() || saving) return;
    setSaving(true);
    const saved = await onRename(conversation.id, editedTitle);
    if (saved) setEditingId(null);
    setSaving(false);
  }

  function deleteChat(conversation) {
    setMenuId(null);
    if (window.confirm(`Delete "${conversation.title}" and all messages in it? This cannot be undone.`)) {
      onDelete(conversation.id);
    }
  }

  return (
    <aside className={`conversation-sidebar${open ? " is-open" : ""}`} aria-label="Chat history">
      <div className="conversation-sidebar-heading">
        <span><ShieldCheck size={18} /> Chat history</span>
        <button type="button" className="conversation-close" aria-label="Close chat history" onClick={onClose}>
          <X size={19} />
        </button>
      </div>
      <button className="new-chat-button" onClick={onNewChat}>
        <MessageSquarePlus size={18} />
        <span>New chat</span>
      </button>
      <div className="conversation-list">
        {Object.entries(grouped).map(([label, items]) => (
          <section className="conversation-group" key={label}>
            <h2>{label}</h2>
            {items.map((conversation) => (
              <div
                className={`conversation-item-row${String(activeId) === String(conversation.id) ? " selected" : ""}`}
                key={conversation.id}
              >
                {editingId === conversation.id ? (
                  <div className="conversation-rename">
                    <input
                      autoFocus
                      aria-label="Rename chat"
                      maxLength={120}
                      value={editedTitle}
                      onChange={(event) => setEditedTitle(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") saveRename(conversation);
                        if (event.key === "Escape") setEditingId(null);
                      }}
                    />
                    <button aria-label="Save chat name" disabled={saving} onClick={() => saveRename(conversation)}><Check size={15} /></button>
                    <button aria-label="Cancel rename" onClick={() => setEditingId(null)}><X size={15} /></button>
                  </div>
                ) : (
                  <>
                    <button
                      className="conversation-item"
                      onClick={() => onSelect(conversation.id)}
                      title={conversation.title}
                    >
                      {conversation.title}
                    </button>
                    <button
                      className="conversation-more"
                      aria-label={`Options for ${conversation.title}`}
                      aria-expanded={menuId === conversation.id}
                      onClick={() => setMenuId(menuId === conversation.id ? null : conversation.id)}
                    >
                      <MoreHorizontal size={17} />
                    </button>
                    {menuId === conversation.id && (
                      <div className="conversation-menu">
                        <button onClick={() => beginRename(conversation)}><Pencil size={15} /> Rename</button>
                        <button className="delete-chat-action" onClick={() => deleteChat(conversation)}><Trash2 size={15} /> Delete chat</button>
                      </div>
                    )}
                  </>
                )}
              </div>
            ))}
          </section>
        ))}
        {conversations.length === 0 && (
          <p className="conversation-empty">Your past chats will appear here.</p>
        )}
      </div>
      <div className="conversation-account">
        <div className="conversation-user">
          <UserAvatar user={user} className="conversation-avatar" />
          <span className="conversation-user-name">{user.first_name || user.username}</span>
        </div>
        <Link to="/profile" className="conversation-action" aria-label="Profile settings" title="Profile settings"><Settings size={17} /> Profile settings</Link>
        <button className="conversation-action" onClick={logout} aria-label="Sign out" title="Sign out"><LogOut size={17} /> Sign out</button>
      </div>
    </aside>
  );
}
