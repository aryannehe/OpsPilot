import { useState } from 'react';
import { Link } from 'react-router-dom';
import { kbApi } from '../api/endpoints';
import useAsync from '../hooks/useAsync';
import useDebounce from '../hooks/useDebounce';
import PageHeader from '../components/PageHeader';
import Pagination from '../components/Pagination';
import { EmptyState, ErrorState, Spinner } from '../components/States';
import { OverdueBadge, SeverityBadge } from '../components/Badges';
import { formatDate, formatMinutes } from '../utils/format';

export default function KnowledgeBase() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const debounced = useDebounce(q);
  const { data, error, loading, reload } = useAsync(() => kbApi.search({ q: debounced || undefined, page }), [debounced, page]);

  return (
    <>
      <PageHeader title="Knowledge base" subtitle="Root causes and fixes from every resolved incident, ranked by relevance." />
      <input
        className="input mb-4 max-w-xl"
        placeholder="Search e.g. 'memory', 'replication slot', 'checkout 502'…"
        value={q}
        onChange={(e) => { setQ(e.target.value); setPage(1); }}
        aria-label="Search knowledge base"
      />
      {loading && !data ? (
        <Spinner />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data.data.length === 0 ? (
        <EmptyState
          title={debounced ? `Nothing found for “${debounced}”` : 'The knowledge base is empty'}
          hint={debounced ? 'Try different keywords.' : 'Resolve an incident with a root cause and fix to add the first entry.'}
        />
      ) : (
        <>
          <div className={`grid gap-4 ${loading ? 'opacity-60' : ''}`}>
            {data.data.map((i) => (
              <article key={i._id} className="card p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <SeverityBadge value={i.severity} />
                  <span className="text-xs text-slate-500">{i.service}</span>
                  {i.slaBreached && <OverdueBadge />}
                  <span className="ml-auto text-xs text-slate-500">
                    Resolved {formatDate(i.resolvedAt)} · took {formatMinutes(i.timeToResolveMinutes)}
                  </span>
                </div>
                <Link to={`/incidents/${i._id}`} className="mt-2 block text-lg font-medium hover:text-indigo-600">{i.title}</Link>
                <div className="mt-3 grid gap-4 text-sm md:grid-cols-2">
                  <div>
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Root cause</p>
                    <p className="whitespace-pre-wrap text-slate-700">{i.rootCause}</p>
                  </div>
                  <div>
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Resolution</p>
                    <p className="whitespace-pre-wrap text-slate-700">{i.resolution}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <Pagination meta={data.meta} onPage={setPage} />
        </>
      )}
    </>
  );
}
