import { Link, NavLink, Route, Routes } from 'react-router-dom';
import Analyzer from './pages/Analyzer';
import BriefPage from './pages/BriefPage';
import ChecklistPage from './pages/ChecklistPage';
import Landing from './pages/Landing';
import QuestionsPage from './pages/QuestionsPage';
import Results from './pages/Results';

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
          <Route path="/projects/:id/results" element={<Results />} />
          <Route path="/projects/:id/brief" element={<BriefPage />} />
          <Route path="/projects/:id/checklist" element={<ChecklistPage />} />
          <Route path="/projects/:id/questions" element={<QuestionsPage />} />
          <Route path="*" element={<h1>Page not found</h1>} />
        </Routes>
      </main>
    </>
  );
}
