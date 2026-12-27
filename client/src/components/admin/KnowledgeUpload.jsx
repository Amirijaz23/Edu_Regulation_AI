import { useState } from "react";
import { toast } from "react-toastify";
import api from "../../api";

export default function KnowledgeUpload({ onUploaded }) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("HEC");
  const [source, setSource] = useState("");
  const [content, setContent] = useState("");
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    const pastedText = content.trim();
    if ((!files.length && !pastedText) || uploading) return;
    setError("");
    setUploading(true);
    const uploaded = [];
    const failed = [];
    if (pastedText) {
      const body = new FormData();
      if (title.trim()) body.append("title", title.trim());
      body.append("category", category);
      body.append("source", source || "Pasted text");
      body.append("content", content);
      try {
        const { data } = await api.post("/admin/knowledge/", body);
        uploaded.push(data);
      } catch (err) {
        console.error("Could not index pasted information", err);
        failed.push("pasted text");
      }
    }
    for (const file of files) {
      const body = new FormData();
      if (title.trim()) body.append("title", title.trim());
      body.append("category", category);
      body.append("source", source || file.name);
      body.append("file", file);
      try {
        const { data } = await api.post("/admin/knowledge/", body);
        uploaded.push(data);
      } catch (err) {
        console.error(`Could not upload ${file.name}`, err);
        failed.push(file.name);
      }
    }
    if (uploaded.length) {
      uploaded.forEach(onUploaded);
      toast.success(`${uploaded.length} document${uploaded.length === 1 ? "" : "s"} queued for indexing.`);
    }
    if (failed.length) {
      const message = `Could not upload: ${failed.join(", ")}`;
      setError(message);
      toast.error(message);
    }
    if (uploaded.length === files.length + (pastedText ? 1 : 0)) {
      setTitle("");
      setSource("");
      setContent("");
      setFiles([]);
      event.target.reset();
    }
    setUploading(false);
  }

  return (
    <form className="knowledge-upload" onSubmit={submit}>
      <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Document title (optional)" />
      <select value={category} onChange={(event) => setCategory(event.target.value)}>
        {["HEC", "PEC", "PMDC", "PHARMACY", "NURSING", "OTHERS"].map((item) => <option key={item}>{item}</option>)}
      </select>
      <input value={source} onChange={(event) => setSource(event.target.value)} placeholder="Source (optional)" />
      <label className="upload-file-label">
        Paste additional information
        <textarea
          value={content}
          onChange={(event) => setContent(event.target.value)}
          placeholder="Paste text to add it to the searchable knowledge base"
          rows={5}
        />
      </label>
      <label className="upload-file-label">
        Documents
        <input required={!content.trim()} multiple type="file" accept=".md,.markdown,.txt,.pdf" onChange={(event) => setFiles(Array.from(event.target.files || []))} />
      </label>
      {files.length > 0 && <small>{files.length} file{files.length === 1 ? "" : "s"} selected</small>}
      <small>Pasted text, Markdown, text, and text-based PDF files use the same embedding model and are indexed in the background.</small>
      {error && <small className="error">{error}</small>}
      <button className="primary-button" type="submit" disabled={(!files.length && !content.trim()) || uploading}>
        {uploading ? "Uploading..." : "Upload and index"}
      </button>
    </form>
  );
}
