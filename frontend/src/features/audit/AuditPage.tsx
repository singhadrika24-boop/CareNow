import { useMemo, useState } from 'react';
import { FileClock } from 'lucide-react';
import { useCareNow } from '../../store/useCareNow';
import { EmptyState, PageHeader, Panel } from '../../components/ui';
import { fmtTime } from '../../engine/time';

export default function AuditPage() {
  const audit = useCareNow((s) => s.data.audit);
  const [q, setQ] = useState('');
  const rows = useMemo(
    () => [...audit].reverse().filter((e) => !q.trim() || `${e.actor} ${e.action} ${e.detail}`.toLowerCase().includes(q.toLowerCase())),
    [audit, q],
  );
  return (
    <>
      <PageHeader title="Audit log" subtitle="Every approval, acknowledgement, correction and status change, with who did it and when." />
      <input className="input" style={{ maxWidth: 360 }} placeholder="Filter by person, action or detail" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter audit log" />
      <Panel flush>
        {rows.length === 0 ? <EmptyState icon={<FileClock size={28} />} title="No matching events" /> : (
          <div className="table-scroll">
            <table className="table">
              <thead><tr><th>Time</th><th>Who</th><th>Action</th><th>Detail</th></tr></thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id}>
                    <td className="num small">{fmtTime(e.at)}</td>
                    <td className="small">{e.actor}</td>
                    <td className="small"><strong>{e.action}</strong></td>
                    <td className="small muted">{e.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
