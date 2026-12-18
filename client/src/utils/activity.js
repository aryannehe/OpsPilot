import { cap } from './format';

/** Human sentence for one ActivityLog entry. */
export function describeActivity(a) {
  switch (a.action) {
    case 'created':
      return `reported this incident${a.to?.severity ? ` as ${a.to.severity}` : ''}`;
    case 'assigned':
      if (!a.to) return `unassigned ${a.from?.name || 'the incident'}`;
      return a.from ? `reassigned from ${a.from.name} to ${a.to.name}` : `assigned it to ${a.to.name}`;
    case 'status_changed':
      return `moved status ${cap(a.from)} → ${cap(a.to)}`;
    case 'resolved':
      return 'resolved the incident';
    case 'reopened':
      return 'reopened the incident';
    case 'severity_changed':
      return `changed severity ${cap(a.from)} → ${cap(a.to)}`;
    case 'updated':
      return `edited ${(a.to?.fields || []).join(', ') || 'details'}`;
    case 'commented':
      return 'added a comment';
    default:
      return a.action;
  }
}

export const ACTIVITY_DOT = {
  created: 'bg-slate-400',
  assigned: 'bg-indigo-500',
  status_changed: 'bg-violet-500',
  resolved: 'bg-emerald-500',
  reopened: 'bg-amber-500',
  severity_changed: 'bg-orange-500',
  updated: 'bg-sky-500',
  commented: 'bg-slate-300',
};
