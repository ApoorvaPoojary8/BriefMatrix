import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useParams } from 'react-router-dom';
import { api } from '../api';

export interface Brief {
  id: string;
  overview: string;
  objectives: string[];
  deliverables: Item[]; features: Item[]; pages: Item[]; constraints: Item[];
  dates: Item[]; responsibilities: Item[]; acceptanceCriteria: Item[];
  unresolvedFields: { id: string; field: string; reason: string }[];
  checklist: { id: string; task: string; completed: boolean }[];
  questions: { id: string; question: string; priority: string }[];
}
export interface Item { id: string; title: string; description: string; owner?: string }
export type Save = (changes: Partial<Brief>) => Promise<void>;

interface Props { title: string; children: (brief: Brief, save: Save, saving: boolean) => ReactNode }

export default function BriefShell({ title, children }: Props) {
  const { id } = useParams();
  const [brief, setBrief] = useState<Brief | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api<Brief>(`/projects/${id}/brief`)
      .then((b) => active && setBrief(b))
      .catch((e: Error & { code?: string }) => {
        if (!active) return;
        if (e.code === 'BRIEF_NOT_FOUND') setMissing(true);
        else setError(e.message);
      });
    return () => { active = false; };
  }, [id]);

  async function run(request: () => Promise<Brief>) {
    setBusy(true);
    setError('');
    try {
      setBrief(await request());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const save: Save = (changes) => run(() => api<Brief>(`/briefs/${brief!.id}`, 'PUT', changes));

  return (
    <>
      <nav className="tabs">
        <NavLink to={`/projects/${id}/results`}>Results</NavLink>
        <NavLink to={`/projects/${id}/brief`}>Brief</NavLink>
        <NavLink to={`/projects/${id}/checklist`}>Checklist</NavLink>
        <NavLink to={`/projects/${id}/questions`}>Questions</NavLink>
      </nav>
      <h1>{title}</h1>
      {error && <p role="alert">{error}</p>}
      {brief ? children(brief, save, busy) : missing ? (
        <button className="button" disabled={busy} onClick={() => run(() => api<Brief>(`/projects/${id}/brief`, 'POST'))}>
          {busy ? 'Generating…' : 'Generate brief'}
        </button>
      ) : !error && <p>Loading…</p>}
    </>
  );
}
