import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { incidentApi, userApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import useAsync from '../hooks/useAsync';
import { Alert, ErrorState, Spinner } from '../components/States';
import { OverdueBadge, SeverityBadge, StatusBadge } from '../components/Badges';
import { cap, fieldErrors, formatDate, formatMinutes, slaRemaining, timeAgo, SEVERITIES } from '../utils/format';
import { describeActivity, ACTIVITY_DOT } from '../utils/activity';

const ACTION_LABEL = {
  investigating: 'Start investigating',
  identified: 'Mark cause identified',
  resolved: 'Resolve',
  closed: 'Close',
};

function Section({ title, children, right }) {
  return (
    <section className="card p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-medium">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

function ResolveForm({ incident, onSubmit, onCancel, busy, errors }) {
  const [rootCause, setRootCause] = useState(incident.rootCause || '');
  const [resolution, setResolution] = useState(incident.resolution || '');
  return (
    <form
      className="mt-4 space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ status: 'resolved', rootCause, resolution });
      }}
    >
      <p className="text-sm text-emerald-800">Resolved incidents feed the knowledge base, so both fields are required.</p>
      <div>
        <label className="label" htmlFor="rootCause">Root cause</label>
        <textarea id="rootCause" rows={3} className="input" value={rootCause} onChange={(e) => setRootCause(e.target.value)} />
        {errors.rootCause && <p className="field-error">{errors.rootCause}</p>}
      </div>
      <div>
        <label className="label" htmlFor="resolution">Resolution / fix applied</label>
        <textarea id="resolution" rows={3} className="input" value={resolution} onChange={(e) => setResolution(e.target.value)} />
        {errors.resolution && <p className="field-error">{errors.resolution}</p>}
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
        <button className="btn-primary bg-emerald-600 hover:bg-emerald-700" disabled={busy || !rootCause.trim() || !resolution.trim()}>
          {busy ? 'Resolving…' : 'Confirm resolution'}
        </button>
      </div>
    </form>
  );
}

function EditForm({ incident, onSave, onCancel, busy, errors }) {
  const [form, setForm] = useState({
    title: incident.title,
    description: incident.description,
    severity: incident.severity,
    service: incident.service,
  });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); onSave(form); }}>
      <div>
        <label className="label" htmlFor="e-title">Title</label>
        <input id="e-title" className="input" value={form.title} onChange={set('title')} />
        {errors.title && <p className="field-error">{errors.title}</p>}
      </div>
      <div>
        <label className="label" htmlFor="e-desc">Description</label>
        <textarea id="e-desc" rows={4} className="input" value={form.description} onChange={set('description')} />
        {errors.description && <p className="field-error">{errors.description}</p>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="e-sev">Severity</label>
          <select id="e-sev" className="input" value={form.severity} onChange={set('severity')}>
            {SEVERITIES.map((s) => <option key={s} value={s}>{cap(s)}</option>)}
          </select>
          {form.severity !== incident.severity && (
            <p className="mt-1 text-xs text-amber-700">The SLA deadline will be recalculated from the report time.</p>
          )}
        </div>
        <div>
          <label className="label" htmlFor="e-svc">Service</label>
          <input id="e-svc" className="input" value={form.service} onChange={set('service')} />
          {errors.service && <p className="field-error">{errors.service}</p>}
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
        <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
      </div>
    </form>
  );
}

export default function IncidentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();

  const detail = useAsync(() => incidentApi.get(id).then((r) => r.data), [id]);
  const comments = useAsync(() => incidentApi.comments(id).then((r) => r.data), [id]);
  const activity = useAsync(() => incidentApi.activity(id).then((r) => r.data), [id]);
  const users = useAsync(() => (isAdmin ? userApi.directory().then((r) => r.data) : Promise.resolve([])), [isAdmin]);

  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [errors, setErrors] = useState({});
  const [resolving, setResolving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [comment, setComment] = useState('');

  if (detail.loading && !detail.data) return <Spinner />;
  if (detail.error) {
    return (
      <div className="space-y-4">
        <Link to="/incidents" className="text-sm text-indigo-600 hover:underline">← All incidents</Link>
        <ErrorState error={detail.error} onRetry={detail.error.status === 404 ? undefined : detail.reload} />
      </div>
    );
  }

  const { incident, permissions } = detail.data;
  const active = ['open', 'investigating', 'identified'].includes(incident.status);

  /** Runs a mutation, then refreshes the incident and its timeline. */
  const run = async (fn, after) => {
    setBusy(true);
    setActionError('');
    setErrors({});
    try {
      const res = await fn();
      if (res?.data?.incident) detail.setData(res.data);
      activity.reload();
      after?.();
    } catch (err) {
      setActionError(err.message);
      setErrors(fieldErrors(err));
      // A 409 usually means someone else moved the incident: show the latest state.
      if (err.status === 409) detail.reload();
    } finally {
      setBusy(false);
    }
  };

  const transition = (to) => {
    if (to === 'resolved') return setResolving(true);
    return run(() => incidentApi.setStatus(id, { status: to }));
  };

  const remove = async () => {
    if (!window.confirm('Delete this incident, its comments and its audit trail? This cannot be undone.')) return;
    setBusy(true);
    try {
      await incidentApi.remove(id);
      navigate('/incidents', { replace: true });
    } catch (err) {
      setActionError(err.message);
      setBusy(false);
    }
  };

  const addComment = async (e) => {
    e.preventDefault();
    if (!comment.trim()) return;
    await run(() => incidentApi.addComment(id, comment.trim()), () => {
      setComment('');
      comments.reload();
    });
  };

  const isReopen = (to) => incident.status === 'resolved' && to === 'investigating';

  return (
    <div className="space-y-4">
      <Link to="/incidents" className="text-sm text-indigo-600 hover:underline">← All incidents</Link>

      <div className="card p-6">
        <div className="flex flex-wrap items-center gap-2">
          <SeverityBadge value={incident.severity} />
          <StatusBadge value={incident.status} />
          {incident.slaBreached && <OverdueBadge />}
          <span className="text-sm text-slate-500">· {incident.service}</span>
        </div>
        <h1 className="mt-3 text-2xl font-semibold text-slate-900">{incident.title}</h1>
        <p className="mt-1 text-sm text-slate-500">
          Reported by {incident.createdBy?.name} · {formatDate(incident.createdAt)}
        </p>

        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-slate-500">Assignee</dt>
            <dd className="font-medium">{incident.assignee?.name || 'Unassigned'}</dd>
          </div>
          <div>
            <dt className="text-slate-500">SLA deadline</dt>
            <dd className="font-medium">{formatDate(incident.slaDueAt)}</dd>
            {active && <dd className={`text-xs ${incident.slaBreached ? 'text-rose-600' : 'text-slate-500'}`}>{slaRemaining(incident.slaDueAt)}</dd>}
          </div>
          <div>
            <dt className="text-slate-500">Resolved</dt>
            <dd className="font-medium">{formatDate(incident.resolvedAt)}</dd>
            {incident.resolvedAt && (
              <dd className="text-xs text-slate-500">
                in {formatMinutes(Math.round((new Date(incident.resolvedAt) - new Date(incident.createdAt)) / 60000))}
              </dd>
            )}
          </div>
          <div>
            <dt className="text-slate-500">Last updated</dt>
            <dd className="font-medium">{timeAgo(incident.updatedAt)}</dd>
          </div>
        </dl>

        {actionError && <div className="mt-4"><Alert>{actionError}</Alert></div>}

        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-5">
          {permissions.allowedTransitions.map((to) => (
            <button
              key={to}
              className={isReopen(to) ? 'btn-secondary' : to === 'resolved' ? 'btn-primary bg-emerald-600 hover:bg-emerald-700' : 'btn-primary'}
              disabled={busy || resolving}
              onClick={() => transition(to)}
            >
              {isReopen(to) ? 'Reopen' : ACTION_LABEL[to]}
            </button>
          ))}
          {!permissions.canChangeStatus && incident.status !== 'closed' && (
            <p className="text-sm text-slate-500">Only the assigned engineer or an admin can change the status.</p>
          )}
          {incident.status === 'closed' && <p className="text-sm text-slate-500">This incident is closed.</p>}
          <div className="ml-auto flex gap-2">
            {permissions.canEdit && !editing && <button className="btn-secondary" onClick={() => setEditing(true)}>Edit</button>}
            {permissions.canDelete && <button className="btn-danger" disabled={busy} onClick={remove}>Delete</button>}
          </div>
        </div>

        {resolving && (
          <ResolveForm
            incident={incident}
            busy={busy}
            errors={errors}
            onCancel={() => setResolving(false)}
            onSubmit={(body) => run(() => incidentApi.setStatus(id, body), () => setResolving(false))}
          />
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Section title="Details">
            {editing ? (
              <EditForm
                incident={incident}
                busy={busy}
                errors={errors}
                onCancel={() => setEditing(false)}
                onSave={(form) => run(() => incidentApi.update(id, form), () => setEditing(false))}
              />
            ) : (
              <p className="whitespace-pre-wrap text-sm text-slate-700">{incident.description}</p>
            )}
          </Section>

          {(incident.rootCause || incident.resolution) && (
            <Section title="Root cause & resolution">
              <div className="space-y-3 text-sm">
                <div>
                  <p className="font-medium text-slate-600">Root cause</p>
                  <p className="whitespace-pre-wrap">{incident.rootCause}</p>
                </div>
                <div>
                  <p className="font-medium text-slate-600">Resolution</p>
                  <p className="whitespace-pre-wrap">{incident.resolution}</p>
                </div>
              </div>
            </Section>
          )}

          <Section title={`Comments${comments.data ? ` (${comments.data.length})` : ''}`}>
            {comments.loading && !comments.data ? (
              <Spinner label="Loading comments…" />
            ) : comments.error ? (
              <ErrorState error={comments.error} onRetry={comments.reload} />
            ) : (
              <>
                {comments.data.length === 0 && <p className="text-sm text-slate-500">No comments yet. Share findings as you investigate.</p>}
                <ul className="space-y-3">
                  {comments.data.map((c) => (
                    <li key={c._id} className="rounded-lg bg-slate-50 p-3 text-sm">
                      <p className="mb-1 text-xs text-slate-500">
                        <span className="font-medium text-slate-700">{c.author?.name}</span> · {timeAgo(c.createdAt)}
                      </p>
                      <p className="whitespace-pre-wrap">{c.body}</p>
                    </li>
                  ))}
                </ul>
                <form onSubmit={addComment} className="mt-4 flex gap-2">
                  <input className="input" placeholder="Add a comment…" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} />
                  <button className="btn-primary" disabled={busy || !comment.trim()}>Post</button>
                </form>
              </>
            )}
          </Section>
        </div>

        <div className="space-y-4">
          {permissions.canAssign && (
            <Section title="Assignment">
              <select
                className="input"
                value={incident.assignee?._id || ''}
                disabled={busy}
                onChange={(e) => run(() => incidentApi.assign(id, e.target.value || null))}
                aria-label="Assignee"
              >
                <option value="">Unassigned</option>
                {(users.data || []).map((u) => <option key={u._id} value={u._id}>{u.name} ({u.role})</option>)}
              </select>
            </Section>
          )}

          <Section title="Activity timeline">
            {activity.loading && !activity.data ? (
              <Spinner label="Loading…" />
            ) : activity.error ? (
              <ErrorState error={activity.error} onRetry={activity.reload} />
            ) : (
              <ol className="relative space-y-4 border-l border-slate-200 pl-4">
                {activity.data.map((a) => (
                  <li key={a._id} className="text-sm">
                    <span className={`absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full ${ACTIVITY_DOT[a.action]}`} />
                    <p>
                      <span className="font-medium">{a.actor?.name}</span> {describeActivity(a)}
                    </p>
                    <p className="text-xs text-slate-400">{formatDate(a.timestamp)}</p>
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}
