import BriefShell from './BriefShell';

export default function ChecklistPage() {
  return (
    <BriefShell title="Checklist">
      {(brief, save, saving) => brief.checklist.length === 0 ? <p>No confirmed tasks yet.</p> : (
        <>
          <p>{brief.checklist.filter((c) => c.completed).length} of {brief.checklist.length} done</p>
          {brief.checklist.map((item) => (
            <label key={item.id} className="check">
              <input type="checkbox" checked={item.completed} disabled={saving}
                onChange={() => save({
                  checklist: brief.checklist.map((c) => c.id === item.id ? { ...c, completed: !c.completed } : c),
                })} />
              {item.task}
            </label>
          ))}
        </>
      )}
    </BriefShell>
  );
}
