import { Link } from 'react-router-dom';
import { dashboardApi } from '../api/endpoints';
import useAsync from '../hooks/useAsync';
import PageHeader from '../components/PageHeader';
import { ErrorState, Spinner } from '../components/States';
import { SeverityBadge } from '../components/Badges';
import { cap, formatMinutes, timeAgo, SEVERITIES, STATUSES } from '../utils/format';
import { describeActivity, ACTIVITY_DOT } from '../utils/activity';

const SEV_BAR = { critical: 'bg-rose-500', high: 'bg-orange-500', medium: 'bg-amber-400', low: 'bg-sky-500' };
const STATUS_BAR = {
  open: 'bg-slate-400', investigating: 'bg-violet-500', identified: 'bg-blue-500', resolved: 'bg-emerald-500', closed: 'bg-zinc-400',
};

function Stat({ label, value, to, tone = 'text-slate-900', hint }) {
  const body = (
    <div className="card h-full p-5 transition hover:border-indigo-300">
      <p className="text-sm text-slate-500">{label}</p>
      <p className={`mt-2 text-3xl font-semibold ${tone}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}

function Bars({ title, data, keys, colors, linkFor }) {
  const max = Math.max(1, ...keys.map((k) => data[k] || 0));
  return (
    <div className="card p-5">
      <h2 className="mb-4 font-medium">{title}</h2>
      <div className="space-y-3">
        {keys.map((k) => (
          <Link key={k} to={linkFor(k)} className="grid grid-cols-[100px_1fr_32px] items-center gap-3 text-sm hover:opacity-80">
            <span className="text-slate-600">{cap(k)}</span>
            <span className="h-2.5 rounded-full bg-slate-100">
              <span className={`block h-2.5 rounded-full ${colors[k]}`} style={{ width: `${((data[k] || 0) / max) * 100}%` }} />
            </span>
            <span className="text-right font-medium tabular-nums">{data[k] || 0}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { data, error, loading, reload } = useAsync(() => dashboardApi.stats().then((r) => r.data));

  if (loading && !data) return <Spinner />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  const { totals } = data;
  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Live view of incident load, SLA health and resolution speed"
        actions={<button className="btn-secondary" onClick={reload}>Refresh</button>}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Open" value={totals.open} to="/incidents?status=open" />
        <Stat label="Investigating" value={totals.investigating} to="/incidents?status=investigating" tone="text-violet-700" />
        <Stat label="Critical (active)" value={totals.criticalActive} to="/incidents?severity=critical&status=open,investigating,identified" tone="text-rose-600" />
        <Stat label="SLA breached (active)" value={totals.slaBreachedActive} to="/incidents?breached=true&status=open,investigating,identified" tone="text-rose-600" hint={`${totals.slaBreachedTotal} breached all-time`} />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Mean time to resolve" value={formatMinutes(data.mttrMinutes)} hint={`across ${data.resolvedCount} resolved`} />
        <Stat label="Resolved within SLA" value={data.slaComplianceRate === null ? '—' : `${data.slaComplianceRate}%`} />
        <Stat label="Active incidents" value={totals.active} to="/incidents?status=open,investigating,identified" />
        <Stat label="Assigned to me" value={totals.assignedToMe} to="/incidents?assignee=me&status=open,investigating,identified" tone="text-indigo-600" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Bars title="Active incidents by severity" data={data.activeBySeverity} keys={SEVERITIES} colors={SEV_BAR}
          linkFor={(k) => `/incidents?severity=${k}&status=open,investigating,identified`} />
        <Bars title="All incidents by status" data={data.byStatus} keys={STATUSES} colors={STATUS_BAR} linkFor={(k) => `/incidents?status=${k}`} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <h2 className="mb-4 font-medium">Recent activity</h2>
          {data.recentActivity.length === 0 ? (
            <p className="text-sm text-slate-500">No activity yet.</p>
          ) : (
            <ul className="space-y-3">
              {data.recentActivity.map((a) => (
                <li key={a._id} className="flex gap-3 text-sm">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${ACTIVITY_DOT[a.action]}`} />
                  <div className="min-w-0">
                    <p>
                      <span className="font-medium">{a.actor?.name || 'Someone'}</span> {describeActivity(a)}
                      {a.incidentId && (
                        <>
                          {' on '}
                          <Link to={`/incidents/${a.incidentId._id}`} className="text-indigo-600 hover:underline">
                            {a.incidentId.title}
                          </Link>
                        </>
                      )}
                    </p>
                    <p className="text-xs text-slate-400">{timeAgo(a.timestamp)}</p>
                  </div>
                  {a.incidentId && <span className="ml-auto"><SeverityBadge value={a.incidentId.severity} /></span>}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="card p-5">
          <h2 className="mb-4 font-medium">Engineer workload</h2>
          {data.workload.length === 0 ? (
            <p className="text-sm text-slate-500">No active assignments.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {data.workload.map((w) => (
                <li key={w.userId} className="flex justify-between">
                  <span>{w.name}</span>
                  <span className="font-medium tabular-nums">{w.count} active</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}
