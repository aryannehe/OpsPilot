import { useState } from 'react';
import { userApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import useAsync from '../hooks/useAsync';
import PageHeader from '../components/PageHeader';
import { Alert, ErrorState, Spinner } from '../components/States';
import { RoleBadge } from '../components/Badges';
import { formatDate } from '../utils/format';

export default function Users() {
  const { user: me } = useAuth();
  const { data, error, loading, reload, setData } = useAsync(() => userApi.list().then((r) => r.data));
  const [message, setMessage] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const changeRole = async (u, role) => {
    setBusyId(u._id);
    setMessage(null);
    try {
      const res = await userApi.setRole(u._id, role);
      setData(data.map((x) => (x._id === u._id ? res.data : x)));
      setMessage({ tone: 'success', text: `${u.name} is now ${role === 'admin' ? 'an admin' : 'an engineer'}.` });
    } catch (err) {
      setMessage({ tone: 'error', text: err.message });
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !data) return <Spinner />;
  if (error) return <ErrorState error={error} onRetry={reload} />;

  return (
    <>
      <PageHeader title="Users" subtitle="Manage who can assign, delete and administer incidents." />
      {message && <div className="mb-4"><Alert tone={message.tone}>{message.text}</Alert></div>}
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Joined</th>
              <th className="px-4 py-3 text-right">Change role</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.map((u) => (
              <tr key={u._id}>
                <td className="px-4 py-3 font-medium">{u.name}{u._id === me._id && <span className="ml-2 text-xs text-slate-400">(you)</span>}</td>
                <td className="px-4 py-3 text-slate-600">{u.email}</td>
                <td className="px-4 py-3"><RoleBadge value={u.role} /></td>
                <td className="px-4 py-3 text-slate-500">{formatDate(u.createdAt)}</td>
                <td className="px-4 py-3 text-right">
                  <select
                    className="input w-36"
                    value={u.role}
                    disabled={busyId === u._id || u._id === me._id}
                    onChange={(e) => changeRole(u, e.target.value)}
                    aria-label={`Role for ${u.name}`}
                  >
                    <option value="engineer">Engineer</option>
                    <option value="admin">Admin</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
