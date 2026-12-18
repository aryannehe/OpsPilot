import { cap } from '../utils/format';

const SEVERITY = {
  critical: 'bg-rose-100 text-rose-700 ring-rose-200',
  high: 'bg-orange-100 text-orange-700 ring-orange-200',
  medium: 'bg-amber-100 text-amber-800 ring-amber-200',
  low: 'bg-sky-100 text-sky-700 ring-sky-200',
};

const STATUS = {
  open: 'bg-slate-100 text-slate-700 ring-slate-200',
  investigating: 'bg-violet-100 text-violet-700 ring-violet-200',
  identified: 'bg-blue-100 text-blue-700 ring-blue-200',
  resolved: 'bg-emerald-100 text-emerald-700 ring-emerald-200',
  closed: 'bg-zinc-200 text-zinc-600 ring-zinc-300',
};

const base = 'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap';

export const SeverityBadge = ({ value }) => <span className={`${base} ${SEVERITY[value] || ''}`}>{cap(value)}</span>;
export const StatusBadge = ({ value }) => <span className={`${base} ${STATUS[value] || ''}`}>{cap(value)}</span>;
export const OverdueBadge = () => <span className={`${base} bg-rose-600 text-white ring-rose-600`}>Overdue</span>;
export const RoleBadge = ({ value }) => (
  <span className={`${base} ${value === 'admin' ? 'bg-indigo-100 text-indigo-700 ring-indigo-200' : 'bg-slate-100 text-slate-600 ring-slate-200'}`}>
    {cap(value)}
  </span>
);
