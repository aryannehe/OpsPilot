import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { incidentApi, kbApi } from '../api/endpoints';
import useDebounce from '../hooks/useDebounce';
import PageHeader from '../components/PageHeader';
import { Alert } from '../components/States';
import { SeverityBadge } from '../components/Badges';
import { cap, fieldErrors, SEVERITIES } from '../utils/format';

const SLA_LABEL = { critical: '1 hour', high: '4 hours', medium: '24 hours', low: '72 hours' };

function validate(f) {
  const e = {};
  if (f.title.trim().length < 5) e.title = 'Title must be at least 5 characters';
  if (f.description.trim().length < 10) e.description = 'Describe the impact in at least 10 characters';
  if (!f.severity) e.severity = 'Choose a severity';
  if (f.service.trim().length < 2) e.service = 'Name the affected service';
  return e;
}

export default function ReportIncident() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ title: '', description: '', severity: '', service: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);
  const [similar, setSimilar] = useState([]);

  // Suggest past resolved incidents that look like this one, while the user types.
  const draft = useDebounce(`${form.title} ${form.description}`.trim(), 500);
  useEffect(() => {
    if (draft.length < 8) return undefined;
    let live = true;
    kbApi.similar(draft).then((r) => live && setSimilar(r.data)).catch(() => {});
    return () => { live = false; };
  }, [draft]);

  // Hide stale suggestions once the draft is cleared, without an extra render.
  const shownSimilar = draft.length >= 8 ? similar : [];

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const v = validate(form);
    setErrors(v);
    if (Object.keys(v).length) return;
    setBusy(true);
    setServerError('');
    try {
      const res = await incidentApi.create(form);
      navigate(`/incidents/${res.data.incident._id}`);
    } catch (err) {
      setErrors(fieldErrors(err));
      setServerError(err.message);
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Report an incident" subtitle="The SLA clock starts when you submit." />
      <div className="grid gap-6 lg:grid-cols-3">
        <form onSubmit={submit} className="card space-y-4 p-6 lg:col-span-2" noValidate>
          {serverError && <Alert>{serverError}</Alert>}
          <div>
            <label className="label" htmlFor="title">Title</label>
            <input id="title" className="input" value={form.title} onChange={set('title')} placeholder="e.g. Checkout API returning 502s" />
            {errors.title && <p className="field-error">{errors.title}</p>}
          </div>
          <div>
            <label className="label" htmlFor="description">Description</label>
            <textarea id="description" rows={5} className="input" value={form.description} onChange={set('description')}
              placeholder="What is broken, since when, who is affected, any alerts or error messages" />
            {errors.description && <p className="field-error">{errors.description}</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="severity">Severity</label>
              <select id="severity" className="input" value={form.severity} onChange={set('severity')}>
                <option value="">Select…</option>
                {SEVERITIES.map((s) => <option key={s} value={s}>{cap(s)} — resolve within {SLA_LABEL[s]}</option>)}
              </select>
              {errors.severity && <p className="field-error">{errors.severity}</p>}
            </div>
            <div>
              <label className="label" htmlFor="service">Affected service</label>
              <input id="service" className="input" value={form.service} onChange={set('service')} placeholder="e.g. checkout-api" />
              {errors.service && <p className="field-error">{errors.service}</p>}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Link to="/incidents" className="btn-secondary">Cancel</Link>
            <button className="btn-primary" disabled={busy}>{busy ? 'Reporting…' : 'Report incident'}</button>
          </div>
        </form>

        <aside className="card h-fit p-5">
          <h2 className="font-medium">Similar past incidents</h2>
          <p className="mb-3 text-xs text-slate-500">Resolved incidents that match what you are typing.</p>
          {shownSimilar.length === 0 ? (
            <p className="text-sm text-slate-400">Start typing a title and description to see matches.</p>
          ) : (
            <ul className="space-y-3">
              {shownSimilar.map((s) => (
                <li key={s._id} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <Link to={`/incidents/${s._id}`} className="text-sm font-medium hover:text-indigo-600">{s.title}</Link>
                    <SeverityBadge value={s.severity} />
                  </div>
                  <p className="mt-1 line-clamp-3 text-xs text-slate-600"><span className="font-medium">Fix:</span> {s.resolution}</p>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </>
  );
}
