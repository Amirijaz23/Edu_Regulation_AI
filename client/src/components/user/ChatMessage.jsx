import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { Database, FileSearch, Info, ShieldCheck, Sparkles, X } from "lucide-react";

export default function ChatMessage({ message }) {
  const [showDetails, setShowDetails] = useState(false);
  const diagnostics = message.diagnostics;
  const embedding = diagnostics?.embedding;
  const retrieval = diagnostics?.retrieval;
  const contextCheck = diagnostics?.context_check;
  const generation = diagnostics?.generation;
  const chunks = retrieval?.chunks || [];
  const hasDiagnostics = diagnostics && Object.keys(diagnostics).length > 0;
  const retrievalSummary = contextCheck?.skipped
    ? contextCheck.reason
    : chunks.length
      ? contextCheck?.supported
        ? "These chunks were sent for context verification and included in the answer-generation prompt."
        : "These chunks were sent for context verification, but the model did not find enough support to use them in the answer-generation prompt."
      : "No retrieved chunks were available to send to the model.";

  return (
    <div className={`message ${message.role}`}>
      {message.role === "bot" && <span className="message-avatar"><ShieldCheck size={16} /></span>}
      <div className={`message-body${message.isStreaming ? " is-streaming" : ""}`}>
        {message.role === "bot"
          ? <div className="answer-markdown"><ReactMarkdown>{message.text}</ReactMarkdown></div>
          : <p>{message.text}</p>}
        {message.isStreaming && (
          <div className="typing-indicator" role="status" aria-live="polite">
            <span>{message.loadingLabel || "Thinking"}</span>
            <span className="progress-dots" aria-hidden="true"><i></i><i></i><i></i></span>
          </div>
        )}
        {(message.latency_ms != null || hasDiagnostics) && (
          <div className="message-meta">
            {hasDiagnostics && (
              <>
                <button
                  type="button"
                  className="answer-details-trigger"
                  aria-label="Show embedding, retrieved chunks, and model output"
                  title="Show embedding, retrieved chunks, and model output"
                  onClick={() => setShowDetails(true)}
                >
                  <Info size={16} />
                </button>
                {showDetails && (
                  <div
                    className="answer-details-backdrop"
                    role="presentation"
                    onClick={(event) => {
                      if (event.target === event.currentTarget) setShowDetails(false);
                    }}
                  >
                    <section
                      className="answer-details-card"
                      role="dialog"
                      aria-modal="true"
                      aria-label="Embedding, retrieval, and model output"
                    >
                      <header className="answer-details-header">
                        <h2>Embedding and model output</h2>
                        <button
                          type="button"
                          aria-label="Close answer details"
                          onClick={() => setShowDetails(false)}
                        >
                          <X size={19} />
                        </button>
                      </header>
                      <div className="inspector-content">
                        <section className="inspector-step">
                          <h3><Database size={16} /> Question embedding</h3>
                          <p>
                            {embedding?.model || "Not available"} · {embedding?.dimensions ?? 0} dimensions
                            {" · "}model ready {embedding?.model_ready_ms ?? 0} ms
                            {" · "}embedding {embedding?.latency_ms ?? 0} ms
                          </p>
                          {embedding?.query_instruction && <p>Query instruction: {embedding.query_instruction}</p>}
                          <pre>{embedding?.input_text || "No embedding input was stored."}</pre>
                          {embedding?.preview?.length > 0 && (
                            <small>
                              Vector preview: [{embedding.preview.map((value) => Number(value).toFixed(4)).join(", ")} …]
                            </small>
                          )}
                        </section>
                        <section className="inspector-step">
                          <h3><FileSearch size={16} /> Retrieved chunks</h3>
                          <p>
                            {retrieval?.knowledge_base || retrieval?.collection || "Knowledge base unavailable"}
                            {" · "}{retrieval?.chunks?.length ?? 0} of {retrieval?.top_k ?? 0} requested
                            {" · "}collection ready {retrieval?.collection_ready_ms ?? 0} ms
                            {" · "}search {retrieval?.latency_ms ?? 0} ms
                          </p>
                          <p>Retrieved for: {retrieval?.query || embedding?.input_text || "Query not stored"}</p>
                          <p>
                            Search scope: {retrieval?.council_filter || "all knowledge-base categories"}
                          </p>
                          {chunks.length ? chunks.map((chunk, index) => (
                            <details className="retrieved-chunk" key={chunk.id || index}>
                              <summary>
                                Chunk {index + 1}
                                {chunk.metadata?.heading && ` · ${chunk.metadata.heading}`}
                                {chunk.metadata?.source_file && ` · ${chunk.metadata.source_file}`}
                                {chunk.metadata?.title && ` · ${chunk.metadata.title}`}
                                {chunk.metadata?.chunk_index != null
                                  && ` · prepared chunk ${chunk.metadata.chunk_index + 1}${chunk.metadata.chunk_count ? ` of ${chunk.metadata.chunk_count}` : ""}`}
                                {chunk.metadata?.council && ` · ${chunk.metadata.council}`}
                                {chunk.distance != null && ` · distance ${chunk.distance.toFixed(4)}`}
                              </summary>
                              <pre>{chunk.text || "No chunk text was stored."}</pre>
                              <small className="chunk-preparation">
                                Preparation: {chunk.metadata?.chunking_strategy
                                  || "Preparation metadata was not recorded for this indexed chunk."}
                                {chunk.metadata?.chunk_characters != null
                                  ? ` · ${chunk.metadata.chunk_characters} characters`
                                  : ""}
                              </small>
                            </details>
                          )) : <p>No chunks were retrieved for this question.</p>}
                          <p>{retrievalSummary}</p>
                        </section>
                        <section className="inspector-step">
                          <h3>
                            <Sparkles size={16} />
                            Language-model generation
                          </h3>
                          <p>
                            {generation?.model || "Not called"}
                            {" · "}prompt assembly {generation?.prompt_assembly_ms ?? 0} ms
                            {" · "}generation {generation?.latency_ms ?? 0} ms
                          </p>
                          <details className="prompt-detail">
                            <summary>View the exact text sent to the model</summary>
                            <pre>
                              {generation?.prompt
                                || "No answer-generation prompt was sent because the context check did not pass."}
                            </pre>
                          </details>
                          <h4>Generated answer</h4>
                          <div className="generated-preview">
                            <ReactMarkdown>{generation?.generated_text || message.text}</ReactMarkdown>
                          </div>
                        </section>
                        <section className="inspector-step">
                          <details className="prompt-detail">
                            <summary>Context verification safeguard</summary>
                            <p>
                              {contextCheck?.skipped
                                ? contextCheck.reason
                                : `${contextCheck?.model || "Not called"} · ${contextCheck?.supported ? "support found" : "support not found"} · ${contextCheck?.latency_ms ?? 0} ms`}
                            </p>
                            <pre>
                              {contextCheck?.prompt || "No context-verification prompt was sent."}
                            </pre>
                          </details>
                        </section>
                      </div>
                    </section>
                  </div>
                )}
              </>
            )}
            {message.latency_ms != null && (
              <small className="response-time" title="Total response time">
                {(message.latency_ms / 1000).toFixed(1)}s
              </small>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
