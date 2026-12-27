import { Link } from "react-router-dom";
import UserLayout from "../../components/user/UserLayout";
import { ArrowRight, GraduationCap, Landmark, MessageSquareText, ShieldCheck } from "lucide-react";

export default function Home({ user, logout }) {
  return (
    <UserLayout user={user} logout={logout}>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">PAKISTAN'S REGULATORY INFORMATION ASSISTANT</p>
          <h1>Regulatory answers,<br/><span>grounded in available information.</span></h1>
          <p className="hero-text">Ask questions about HEC, PEC, PMDC, pharmacy and nursing councils with an assistant designed for clear, context-based guidance.</p>
          <div className="hero-actions">
            <Link className="primary-button" to={user ? "/chat" : "/register"}>Ask a question <ArrowRight size={18} /></Link>
            <Link className="text-button" to={user ? "/chat" : "/login"}>Open AI advisor</Link>
          </div>
        </div>
        <div className="hero-panel">
          <div className="panel-header"><span className="status-dot"></span><span>EduReg Knowledge Assistant</span></div>
          <div className="question-card"><span className="avatar">A</span><p>How do I verify my degree through HEC?</p></div>
          <div className="answer-card"><span className="avatar bot"><ShieldCheck size={16} /></span><div><p>Degree verification usually requires an application through the HEC e-portal and submission of the required academic documents.</p></div></div>
          <div className="panel-councils"><span>HEC</span><span>PEC</span><span>PMDC</span><span>PCP</span><span>PNC</span></div>
        </div>
      </section>
      <section className="features">
        <article><Landmark /><h3>Official council coverage</h3><p>Search across Pakistan's major educational and professional authorities.</p></article>
        <article><MessageSquareText /><h3>Context-aware answers</h3><p>Retrieval-Augmented Generation grounds responses in the knowledge base.</p></article>
        <article><GraduationCap /><h3>Designed for users</h3><p>Clear guidance for students, graduates and professionals.</p></article>
      </section>
    </UserLayout>
  );
}
