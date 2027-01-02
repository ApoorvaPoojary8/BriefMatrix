import { useState } from 'react';
import BriefShell, { type Brief, type Save } from './BriefShell';

function Content({ brief, save, saving }: { brief: Brief; save: Save; saving: boolean }) {
  const [questions, setQuestions] = useState(brief.questions);
  const [copied, setCopied] = useState('');
  if (questions.length === 0) return <p>No questions for the client.</p>;

  async function copy() {
    try {
      await navigator.clipboard.writeText(questions.map((q, i) => `${i + 1}. ${q.question}`).join('\n'));
      setCopied('Questions copied.');
    } catch {
      setCopied('Could not copy. Select the text and copy it yourself.');
    }
  }

  return (
    <>
      {questions.map((q) => (
        <label key={q.id}>
          Priority: {q.priority}
          <textarea rows={2} maxLength={500} value={q.question}
            onChange={(e) => setQuestions(questions.map((x) => x.id === q.id ? { ...x, question: e.target.value } : x))} />
        </label>
      ))}
      <div className="filters">
        <button className="button" disabled={saving || questions.some((q) => !q.question.trim())}
          onClick={() => save({ questions })}>{saving ? 'Saving…' : 'Save changes'}</button>
        <button onClick={copy}>Copy all questions</button>
      </div>
      <p role="status">{copied}</p>
    </>
  );
}

export default function QuestionsPage() {
  return <BriefShell title="Clarification questions">{(b, save, saving) => <Content brief={b} save={save} saving={saving} />}</BriefShell>;
}
