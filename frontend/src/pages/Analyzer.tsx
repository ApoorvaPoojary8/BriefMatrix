import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';

export default function Analyzer() {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [clientName, setClientName] = useState('');
  const [originalRequest, setRequest] = useState('');
  const [projectId, setProjectId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || originalRequest.trim().length < 10) {
      setError('Add a title and a request of at least 10 characters.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const body = { title, clientName, originalRequest };
      // Reuse the project on retry so a failed analysis doesn't create duplicates
      const project = await api<{ id: string }>(
        projectId ? `/projects/${projectId}` : '/projects',
        projectId ? 'PATCH' : 'POST',
        body
      );
      setProjectId(project.id);
      await api(`/projects/${project.id}/analyze`, 'POST');
      navigate(`/projects/${project.id}/results`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <h1>Analyze a request</h1>
      <label>
        Project title
        <input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label>
        Client name (optional)
        <input value={clientName} maxLength={200} onChange={(e) => setClientName(e.target.value)} />
      </label>
      <label>
        Client’s request
        <textarea rows={10} maxLength={20000} value={originalRequest} onChange={(e) => setRequest(e.target.value)} />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="button" disabled={loading}>{loading ? 'Analyzing…' : 'Analyze request'}</button>
    </form>
  );
}
