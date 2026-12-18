import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { incidentApi, userApi } from '../api/endpoints';
import useAsync from '../hooks/useAsync';
import useDebounce from '../hooks/useDebounce';
import PageHeader from '../components/PageHeader';
import Pagination from '../components/Pagination';
import { EmptyState, ErrorState, Spinner } from '../components/States';
import { OverdueBadge, SeverityBadge, StatusBadge } from '../components/Badges';
import { cap, slaRemaining, timeAgo, SEVERITIES, STATUSES } from '../utils/format';

const ACTIVE = 'open,investigating,identified';
const FILTER_KEYS = ['search', 'status', 'severity', 'assignee', 'breached', 'sort', 'page'];

export default function IncidentList() {
  // The URL is the single source of truth for filters, so views are shareable and survive refresh.
  const [params, setParams] = useSearchParams();
  const query = Object.fromEntries(FILTER_KEYS.filter((k) => params.get(k)).map((k) => [k, params.get(k)]));
  const [search, setSearch] = useState(query.search || '');
  const debounced = useDebounce(search);

  const update = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!('page' in changes)) next.delete('page');
    setParams(next, { replace: true });
  };

  useEffect(() => {
    if ((query.search || '') !== debounced) update({ search: debounced });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const key = params.toString();
  const { data, error, loading, reload } = useAsync(() => incidentApi.list({ limit: 10, ...query }), [key]);
  const users = useAsync(() => userApi.directory().then((r) => r.data), []);

  const anyFilter = FILTER_KEYS.some((k) => k !== 'sort' && k !== 'page' && query[k]);

  return (
    <>
      <PageHeader
        title="Incidents"
        subtitle={data ? `${data.meta.total} matching incident${data.meta.total === 1 ? '' : 's'}` : ' '}
        actions={<Link to="/incidents/new" className="btn-primary">Report incident</Link>}
      />

      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-6">
        <input
          className="input sm:col-span-2"
          placeholder="Search title, description, service…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search incidents"
        />
        <select className="input" value={query.status || ''} onChange={(e) => update({ status: e.target.value })} aria-label="Status">
          <option value="">All statuses</option>
          <option value={ACTIVE}>Active (not resolved)</option>
          {STATUSES.map((s) => <option key={s} value={s}>{cap(s)}</option>)}
        </select>
        <select className="input" value={query.severity || ''} onChange={(e) => update({ severity: e.target.value })} aria-label="Severity">
          <option value="">All severities</option>
          {SEVERITIES.map((s) => <option key={s} value={s}>{cap(s)}</option>)}
        </select>
        <select className="input" value={query.assignee || ''} onChange={(e) => update({ assignee: e.target.value })} aria-label="Assignee">
          <option value="">Any assignee</option>
          <option value="me">Assigned to me</option>
          <option value="unassigned">Unassigned</option>
          {(users.data || []).map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}
        </select>
        <select className="input" value={query.sort || 'newest'} onChange={(e) => update({ sort: e.target.value })} aria-label="Sort">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="severity">Severity</option>
          <option value="sla">SLA deadline</option>
          <option value="updated">Recently updated</option>
        </select>
        <label className="flex items-center gap-2 whitespace-nowrap text-sm text-slate-600">
          <input type="checkbox" checked={query.breached === 'true'} onChange={(e) => update({ breached: e.target.checked ? 'true' : '' })} />
          SLA breached only
        </label>
        {anyFilter && (
          <button className="text-left text-sm text-indigo-600 hover:underline" onClick={() => { setSearch(''); setParams({}, { replace: true }); }}>
            Clear filters
          </button>
        )}
      </div>

      {loading && !data ? (
        <Spinner />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data.data.length === 0 ? (
        <EmptyState
          title={anyFilter ? 'No incidents match these filters' : 'No incidents yet'}
          hint={anyFilter ? 'Try widening your search.' : 'When something breaks, report it here.'}
          action={!anyFilter && <Link to="/incidents/new" className="btn-primary mt-2">Report the first incident</Link>}
        />
      ) : (
        <>
          <div className={`card overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Incident</th>
                  <th className="px-4 py-3">Severity</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Assignee</th>
                  <th className="px-4 py-3">SLA</th>
                  <th className="px-4 py-3">Reported</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.data.map((i) => {
                  const active = ['open', 'investigating', 'identified'].includes(i.status);
                  return (
                    <tr key={i._id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <Link to={`/incidents/${i._id}`} className="font-medium text-slate-900 hover:text-indigo-600">{i.title}</Link>
                        <p className="text-xs text-slate-500">{i.service}</p>
                      </td>
                      <td className="px-4 py-3"><SeverityBadge value={i.severity} /></td>
                      <td className="px-4 py-3"><StatusBadge value={i.status} /></td>
                      <td className="px-4 py-3 text-slate-600">{i.assignee?.name || <span className="text-slate-400">Unassigned</span>}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          {i.slaBreached && <OverdueBadge />}
                          {active && <span className="text-xs text-slate-500">{slaRemaining(i.slaDueAt)}</span>}
                          {!active && !i.slaBreached && <span className="text-xs text-emerald-600">Met</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-500">{timeAgo(i.createdAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination meta={data.meta} onPage={(p) => update({ page: String(p) })} />
        </>
      )}
    </>
  );
}
