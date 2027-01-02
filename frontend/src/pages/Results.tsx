import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';

type Level = 'high' | 'medium' | 'low';
type Status = 'Confirmed' | 'Unclear' | 'Missing';

interface Analysis {
  originalRequest: string;
  requirements: { id: string; category: string; title: string; description: string; classification: Status; evidenceQuote: string | null; clarificationReason: string | null }[];
  vagueTerms: { term: string; reason: string; suggestedClarification: string }[];
  missingDecisions: { topic: string; importance: Level; description: string; impact: string }[];
  clarificationQuestions: { id: string; question: string; priority: Level }[];
}

const STATUSES: Status[] = ['Confirmed', 'Unclear', 'Missing'];

export default function Results() {
  const { id } = useParams();
  const [data, setData] = useState<Analysis | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Status | 'All'>('All');

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    api<Analysis>(`/projects/${id}/analysis`)
      .then((d) => active && setData(d))
      .catch((e: Error) => active && setError(e.message));
    return () => { active = false; };
  }, [id]);

  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p>Loading analysis…</p>;

  const shown = data.requirements.filter((r) => filter === 'All' || r.classification === filter);

  return (
    <>
      <h1>Analysis results</h1>
      <Link to={`/projects/${id}/brief`} className="button">Open project brief</Link>
      <details>
        <summary>Original request</summary>
        <p className="request">{data.originalRequest}</p>
      </details>

      <h2>Requirements</h2>
      <div className="filters">
        {(['All', ...STATUSES] as const).map((s) => (
          <button key={s} aria-pressed={filter === s} onClick={() => setFilter(s)}>
            {s} ({data.requirements.filter((r) => s === 'All' || r.classification === s).length})
          </button>
        ))}
      </div>
      {shown.length === 0 && <p>No requirements in this group.</p>}
      {shown.map((r) => (
        <article key={r.id} className={r.classification}>
          <h3>{r.title}</h3>
          <small>{r.classification}, {r.category.replace(/_/g, ' ')}</small>
          <p>{r.description}</p>
          {r.evidenceQuote && <blockquote><mark>“{r.evidenceQuote}”</mark></blockquote>}
          {r.clarificationReason && <p>Why unclear: {r.clarificationReason}</p>}
        </article>
      ))}

      <h2>Vague terms</h2>
      {data.vagueTerms.length === 0 && <p>None found.</p>}
      <ul>
        {data.vagueTerms.map((v) => (
          <li key={v.term}><mark>{v.term}</mark>: {v.reason} Ask: {v.suggestedClarification}</li>
        ))}
      </ul>

      <h2>Missing decisions</h2>
      {data.missingDecisions.length === 0 && <p>None found.</p>}
      <ul>
        {data.missingDecisions.map((m) => (
          <li key={m.topic}><strong>{m.topic}</strong> ({m.importance}): {m.description} Impact: {m.impact}</li>
        ))}
      </ul>

      <h2>Questions for the client</h2>
      {data.clarificationQuestions.length === 0 && <p>None needed.</p>}
      <ol>
        {data.clarificationQuestions.map((q) => (
          <li key={q.id}>{q.question} ({q.priority})</li>
        ))}
      </ol>
    </>
  );
}
