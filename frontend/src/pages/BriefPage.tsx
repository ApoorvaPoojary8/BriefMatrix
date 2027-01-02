import { useState } from 'react';
import BriefShell, { type Brief, type Save } from './BriefShell';

const SECTIONS = [
  ['deliverables', 'Deliverables'], ['features', 'Features'], ['pages', 'Pages'],
  ['constraints', 'Constraints'], ['dates', 'Dates'], ['responsibilities', 'Responsibilities'],
  ['acceptanceCriteria', 'Acceptance criteria'],
] as const;

function Content({ brief, save, saving }: { brief: Brief; save: Save; saving: boolean }) {
  const [overview, setOverview] = useState(brief.overview);
  const [objectives, setObjectives] = useState(brief.objectives.join('\n'));
  return (
    <>
      <label>Overview<textarea rows={5} value={overview} onChange={(e) => setOverview(e.target.value)} /></label>
      <label>Objectives (one per line)<textarea rows={4} value={objectives} onChange={(e) => setObjectives(e.target.value)} /></label>
      <button className="button" disabled={saving || !overview.trim()}
        onClick={() => save({ overview, objectives: objectives.split('\n').map((o) => o.trim()).filter(Boolean) })}>
        {saving ? 'Saving…' : 'Save changes'}
      </button>
      {SECTIONS.map(([key, label]) => (
        <section key={key}>
          <h2>{label}</h2>
          {brief[key].length === 0 ? <p>To be confirmed</p> : (
            <ul>
              {brief[key].map((i) => (
                <li key={i.id}><strong>{i.title}</strong>{i.owner && ` (${i.owner})`}: {i.description}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
      <h2>To be confirmed</h2>
      <ul>{brief.unresolvedFields.map((f) => <li key={f.id}><mark>{f.field}</mark>: {f.reason}</li>)}</ul>
    </>
  );
}

export default function BriefPage() {
  return <BriefShell title="Project brief">{(b, save, saving) => <Content brief={b} save={save} saving={saving} />}</BriefShell>;
}
