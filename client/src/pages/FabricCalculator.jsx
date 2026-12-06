import { useState } from 'react';
import { api } from '../api.js';
import { useAction, useFetch } from '../hooks.js';
import { Alert, Field, fmt, Loader, Stat, Table, Title } from '../components/ui.jsx';

export default function FabricCalculator() {
  const designs = useFetch('/designs');
  const action = useAction();
  const [form, setForm] = useState({ designId: '', meters: '100' });
  const [result, setResult] = useState(null);
  const update = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setResult(null);
  };
  const submit = async (e) => {
    e.preventDefault();
    setResult(null);
    await action.run(async () => {
      setResult(await api.post(`/designs/${form.designId}/calculate`, { meters: form.meters }));
    });
  };

  return (
    <>
      <Title>Fabric calculator</Title>
      <p className="text-sm text-slate-500">Calculate using active designs set by the Owner. This does not issue fabric or save a work entry.</p>
      <Loader q={designs}>{(rows) => rows.length ? (
        <form onSubmit={submit} className="card space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Design" required value={form.designId} onChange={(e) => update('designId', e.target.value)}>
              <option value="">Select design</option>
              {rows.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Field>
            <Field label="Fabric (meters)" type="number" min="0.01" max="1000000" step="0.01" inputMode="decimal"
              required value={form.meters} onChange={(e) => update('meters', e.target.value)} />
          </div>
          <Alert error={action.error} />
          <button className="btn btn-primary w-full sm:w-auto" disabled={action.busy || !form.designId || !(Number(form.meters) > 0)}>
            {action.busy ? 'Calculating…' : 'Calculate pieces'}
          </button>
          {result && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Stat label="Total pieces" value={result.totalPcs} unit="pcs" />
                <Stat label="Average per pc" value={result.averageMeters} unit="m" />
                <Stat label="Leftover fabric" value={result.leftoverMeters} unit="m" />
              </div>
              <Table head={['Size', 'Ratio', 'Meters/pc', 'Pieces', 'Fabric (m)']} rows={result.items.map((item) => ({
                key: item.size,
                cells: [<b>{item.size}</b>, fmt(item.ratio), fmt(item.meters_per_pc), <b>{item.pcs}</b>, fmt(item.pcs * item.meters_per_pc)],
              }))} />
            </div>
          )}
        </form>
      ) : <p className="card text-center text-slate-500">No active designs are available. Ask the Owner to activate a design.</p>}</Loader>
    </>
  );
}
