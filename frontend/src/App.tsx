import { Link, NavLink, Route, Routes } from 'react-router-dom';
import Analyzer from './pages/Analyzer';
import Landing from './pages/Landing';

export default function App() {
  return (
    <>
      <header>
        <Link to="/" className="logo">BriefReady</Link>
        <NavLink to="/analyze">Analyze a request</NavLink>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/analyze" element={<Analyzer />} />
          {/* Issue #3 replaces this placeholder */}
          <Route path="/projects/:id/results" element={<h1>Analysis saved. Results page coming soon.</h1>} />
          <Route path="*" element={<h1>Page not found</h1>} />
        </Routes>
      </main>
    </>
  );
}
