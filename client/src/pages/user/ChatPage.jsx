import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Menu, Send, ShieldCheck } from "lucide-react";
import { toast } from "react-toastify";
import UserLayout from "../../components/user/UserLayout";
import ChatMessage from "../../components/user/ChatMessage";
import ConversationSidebar from "../../components/user/ConversationSidebar";
import api, { API_BASE_URL } from "../../api";

const progressLabels = {
  thinking: "Embedding...",
  embedding: "Embedding...",
  retrieval: "Retrieving chunks...",
  generation: "LLM generation...",
  general_answer: "LLM generation...",
};

export default function ChatPage({ user, logout }) {
  const [text, setText] = useState("");
  const [messages, setMessages] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const conversationId = searchParams.get("conversation");
  const bottomRef = useRef(null);

  useEffect(() => {
    api.get("/conversations/")
      .then(({ data }) => setConversations(data))
      .catch((error) => {
        console.error("Could not load saved conversations", error);
        toast.error("Could not load your saved chats.");
      });
  }, []);

  useEffect(() => {
    if (!conversationId) {
      setMessages([]);
      setLoadingConversation(false);
      return undefined;
    }
    let active = true;
    setMessages([]);
    setLoadingConversation(true);
    api.get(`/conversations/${conversationId}/`)
      .then(({ data }) => {
        if (!active) return;
        setMessages(data.queries.flatMap((item) => [
          { role: "user", text: item.text },
          ...(item.response ? [{
            role: "bot",
            text: item.response.text,
            latency_ms: item.response.latency_ms,
            diagnostics: item.response.diagnostics,
            sources: item.response.sources,
          }] : []),
        ]));
      })
      .catch((error) => {
        if (!active) return;
        console.error("Could not open saved conversation", error);
        toast.error("Could not open that saved chat.");
        setSearchParams({});
      })
      .finally(() => {
        if (active) setLoadingConversation(false);
      });
    return () => { active = false; };
  }, [conversationId, setSearchParams]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: loading ? "auto" : "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    if (!historyOpen) return undefined;
    function closeOnEscape(event) {
      if (event.key === "Escape") setHistoryOpen(false);
    }
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [historyOpen]);

  function startNewChat() {
    setText("");
    setSearchParams({});
  }

  async function renameConversation(id, title) {
    try {
      const { data } = await api.patch(`/conversations/${id}/`, { title: title.trim() });
      setConversations((items) => items.map((item) => item.id === id ? data : item));
      toast.success("Chat renamed.");
      return true;
    } catch (error) {
      console.error("Could not rename conversation", error);
      toast.error(error.response?.data?.title?.[0] || "Could not rename this chat.");
      return false;
    }
  }

  async function deleteConversation(id) {
    try {
      await api.delete(`/conversations/${id}/`);
      setConversations((items) => items.filter((item) => item.id !== id));
      if (String(conversationId) === String(id)) {
        setSearchParams({});
        setMessages([]);
      }
      toast.success("Chat deleted.");
    } catch (error) {
      console.error("Could not delete conversation", error);
      toast.error("Could not delete this chat.");
    }
  }

  async function submit(e) {
    e.preventDefault();
    if (!text.trim() || loading) return;
    const question = text.trim();
    setText("");
    const streamId = `${Date.now()}-${Math.random()}`;
    setMessages((m) => [
      ...m,
      { role: "user", text: question },
      {
        role: "bot",
        text: "",
        streamId,
        isStreaming: true,
        loadingLabel: progressLabels.thinking,
      },
    ]);
    setLoading(true);
    try {
      const streamResponse = await fetch(`${API_BASE_URL}/chat/stream/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(localStorage.getItem("access")
            ? { Authorization: `Bearer ${localStorage.getItem("access")}` }
            : {}),
        },
        body: JSON.stringify({
          text: question,
          conversation_id: conversationId ? Number(conversationId) : null,
        }),
      });
      if (!streamResponse.ok) {
        const error = await streamResponse.json().catch(() => ({}));
        throw new Error(error.detail || "The chat request could not be completed.");
      }

      const reader = streamResponse.body?.getReader();
      if (!reader) throw new Error("The browser could not read the chat response.");
      const decoder = new TextDecoder();
      let buffer = "";
      let data;
      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
        let boundary = buffer.indexOf("\n\n");
        while (boundary !== -1) {
          const block = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          const eventName = block.match(/^event:\s*(.+)$/m)?.[1];
          const dataLine = block.match(/^data:\s*(.+)$/m)?.[1];
          if (eventName && dataLine) {
            const eventData = JSON.parse(dataLine);
            if (eventName === "stage") {
              const label = progressLabels[eventData.stage];
              if (label) {
                setMessages((items) => items.map((item) => item.streamId === streamId
                  ? { ...item, loadingLabel: label }
                  : item));
              }
            }
            if (eventName === "token") {
              setMessages((items) => items.map((item) => item.streamId === streamId
                ? { ...item, text: item.text + eventData.text }
                : item));
            }
            if (eventName === "error") throw new Error(eventData.detail);
            if (eventName === "complete") data = eventData;
          }
          boundary = buffer.indexOf("\n\n");
        }
        if (done) break;
      }
      if (!data) throw new Error("The server ended the response before the answer was ready.");

      const answerResponse = data.query.response;
      setMessages((m) => m.map((item) => item.streamId === streamId ? {
        role: "bot",
        text: answerResponse.text,
        latency_ms: answerResponse.latency_ms,
        diagnostics: answerResponse.diagnostics,
        sources: answerResponse.sources,
        warning: data.warning,
        isStreaming: false,
      } : item));
      setConversations((items) => [
        data.conversation,
        ...items.filter((item) => item.id !== data.conversation.id),
      ]);
      if (!conversationId) setSearchParams({ conversation: String(data.conversation.id) });
    } catch (err) {
      const message = err.response?.data?.detail || err.message || "The AI service could not complete this request.";
      console.error("Could not complete chat request", err);
      setMessages((m) => m.map((item) => item.streamId === streamId
        ? { role: "bot", text: message, isStreaming: false }
        : item));
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <UserLayout user={user} logout={logout} compact>
      <div className="chat-layout">
        {historyOpen && (
          <button
            type="button"
            className="conversation-backdrop"
            aria-label="Close chat history"
            onClick={() => setHistoryOpen(false)}
          />
        )}
        <ConversationSidebar
          user={user}
          conversations={conversations}
          activeId={conversationId}
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
          onSelect={(id) => {
            setSearchParams({ conversation: String(id) });
            setHistoryOpen(false);
          }}
          onNewChat={() => {
            startNewChat();
            setHistoryOpen(false);
          }}
          onRename={renameConversation}
          onDelete={deleteConversation}
          logout={logout}
        />
        <section className="chat-panel">
          <div className="mobile-chat-toolbar">
            <button
              type="button"
              className="mobile-history-button"
              aria-label="Open recent chats"
              aria-expanded={historyOpen}
              onClick={() => setHistoryOpen(true)}
            >
              <Menu size={20} /> <span>Recent chats</span>
            </button>
          </div>
          <div className="messages">
            {loadingConversation && <div className="empty-chat"><h2>Opening your chat...</h2></div>}
            {!loadingConversation && messages.length === 0 && <div className="empty-chat"><ShieldCheck /><h2>Ask a question about education regulations</h2><p>Your conversations are saved here so you can return to them later.</p></div>}
            {messages.map((message, index) => <ChatMessage message={message} key={index} />)}
            <div ref={bottomRef} />
          </div>
          <div className="composer-wrap">
            <form className="composer" onSubmit={submit}>
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Ask about registration, accreditation or admission..."
                aria-label="Ask a question"
              />
              <button aria-label="Send" disabled={loading}><Send size={19} /></button>
            </form>
            <p className="chat-disclaimer">
              AI-generated guidance may be inaccurate and is not official advice from HEC, PEC, PMDC or other regulatory bodies. Verify current requirements with the relevant body.
            </p>
          </div>
        </section>
      </div>
    </UserLayout>
  );
}
