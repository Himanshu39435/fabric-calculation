import { useState } from 'react';
import { useFetch } from '../hooks.js';
import { Badge, Loader, Pager, Table, Title } from '../components/ui.jsx';

export default function Logins() {
  const [page, setPage] = useState(1);
  const q = useFetch(`/dashboard/login-history?page=${page}`);
  return (
    <>
      <Title action={<button className="btn btn-soft" onClick={q.reload}>Refresh</button>}>Login history</Title>
      <Loader q={q}>{(d) => (
        <>
          <Table head={['Time', 'User', 'Entered ID', 'Result', 'Details', 'IP address', 'Device']} rows={d.rows.map((r) => ({
            key: r.id,
            cells: [new Date(r.created_at).toLocaleString('en-GB'), r.name || 'Unknown', r.identifier,
              <Badge ok={r.success}>{r.success ? 'Success' : 'Failed'}</Badge>, r.reason, r.ip,
              <span className="block max-w-48 truncate" title={r.user_agent}>{r.user_agent}</span>],
          }))} />
          <Pager data={d} onPage={setPage} />
        </>
      )}</Loader>
    </>
  );
}
