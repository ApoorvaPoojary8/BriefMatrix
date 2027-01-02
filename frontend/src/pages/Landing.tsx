import { Link } from 'react-router-dom';

export default function Landing() {
  return (
    <>
      <h1>Clarify before you build.</h1>
      <p>Paste a client’s request. BriefReady shows what is confirmed, what is unclear and what is missing.</p>
      <blockquote>
        “Build a <mark>modern</mark> website <mark>ASAP</mark> with Home, Shop and Contact pages.”
      </blockquote>
      <p>How modern? By which date? Ask before you start.</p>
      <Link to="/analyze" className="button">Analyze a request</Link>
    </>
  );
}
