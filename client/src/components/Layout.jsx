import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { RoleBadge } from './Badges';

const link = ({ isActive }) =>
  `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
    isActive ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
  }`;

export default function Layout() {
  const { user, isAdmin, logout } = useAuth();
  const nav = [
    { to: '/', label: 'Dashboard', end: true },
    { to: '/incidents', label: 'Incidents' },
    { to: '/incidents/new', label: 'Report incident' },
    { to: '/knowledge-base', label: 'Knowledge base' },
    ...(isAdmin ? [{ to: '/users', label: 'Users' }] : []),
  ];

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col bg-slate-900 md:sticky md:top-0 md:h-screen md:w-60">
        <div className="flex items-center gap-2 px-5 py-5">
          <img src="/favicon.svg" alt="" className="h-8 w-8" />
          <div>
            <p className="font-semibold text-white">OpsPilot</p>
            <p className="text-xs text-slate-400">Incident management</p>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 md:flex-col">
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end ?? n.to === '/incidents'} className={link}>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto hidden border-t border-slate-800 p-4 md:block">
          <p className="truncate text-sm font-medium text-white">{user?.name}</p>
          <p className="mb-2 truncate text-xs text-slate-400">{user?.email}</p>
          <div className="flex items-center justify-between">
            <RoleBadge value={user?.role} />
            <button onClick={logout} className="text-xs text-slate-400 hover:text-white">
              Sign out
            </button>
          </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <div className="mb-4 flex justify-end md:hidden">
          <button onClick={logout} className="btn-secondary">
            Sign out
          </button>
        </div>
        <Outlet />
      </main>
    </div>
  );
}
