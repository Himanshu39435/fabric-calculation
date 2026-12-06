import { useState } from 'react';
import { api } from '../api.js';
import { useAction, useFetch } from '../hooks.js';
import { Alert, Badge, Field, fmt, Loader, Title } from '../components/ui.jsx';

let nextKey = 0;
const row = (s = {}) => ({ key: ++nextKey, size: s.size ?? '', ratio: s.ratio ?? '', meters_per_pc: s.meters_per_pc ?? 2 });

function Editor({ design, onClose, onSaved }) {
  const [f, setF] = useState(() => ({
    name: design.name ?? '', code: design.code ?? '', active: design.active ?? true,
    sizes: design.sizes?.map(row) ?? [row()],
  }));
  const action = useAction();
  const setSize = (key, field, value) => setF({ ...f, sizes: f.sizes.map((s) => (s.key === key ? { ...s, [field]: value } : s)) });
  const total = f.sizes.reduce((a, s) => a + Number(s.ratio || 0), 0);
  const submit = async (e) => {
    e.preventDefault();
    const body = { ...f, sizes: f.sizes.map(({ key, ...s }) => s) };
    if (await action.run(() => (design.id ? api.put(`/designs/${design.id}`, body) : api.post('/designs', body)))) onSaved();
  };
  return (
    <form onSubmit={submit} className="card space-y-4">
      <h2 className="text-xl font-bold">{design.id ? 'Edit design' : 'New design'}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Design name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <Field label="Design code" required value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} />
      </div>
      <label className="flex min-h-12 items-center gap-3">
        <input type="checkbox" className="h-6 w-6" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />
        Active (can be issued)
      </label>
      {f.sizes.map((s) => (
        <div key={s.key} className="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2">
          <Field label="Size" required maxLength={10} value={s.size} onChange={(e) => setSize(s.key, 'size', e.target.value)} />
          <Field label="Ratio" required type="number" min="0.01" step="0.01" value={s.ratio} onChange={(e) => setSize(s.key, 'ratio', e.target.value)} />
          <Field label="Meters/pc" required type="number" min="0.01" step="0.01" value={s.meters_per_pc} onChange={(e) => setSize(s.key, 'meters_per_pc', e.target.value)} />
          <button type="button" className="btn btn-soft !px-3" aria-label="Remove size" disabled={f.sizes.length === 1}
            onClick={() => setF({ ...f, sizes: f.sizes.filter((x) => x.key !== s.key) })}>✕</button>
        </div>
      ))}
      <p className="text-sm text-slate-500">Total ratio: <b>{fmt(total)}</b>. Changes apply to new fabric issues only.</p>
      <Alert error={action.error} />
      <div className="grid gap-2 sm:grid-cols-3">
        <button type="button" className="btn btn-soft" onClick={() => setF({ ...f, sizes: [...f.sizes, row()] })}>+ Add size</button>
        <button type="button" className="btn btn-soft" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={action.busy}>{action.busy ? 'Saving…' : 'Save design'}</button>
      </div>
    </form>
  );
}

export default function Designs() {
  const q = useFetch('/designs');
  const [editing, setEditing] = useState(null);
  if (editing) return <Editor design={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); q.reload(); }} />;
  return (
    <>
      <Title action={<button className="btn btn-primary" onClick={() => setEditing({})}>+ New design</button>}>Designs</Title>
      <Loader q={q}>{(list) => (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((d) => (
            <article key={d.id} className="card space-y-3">
              <div className="flex justify-between gap-2">
                <div><h2 className="font-bold">{d.name}</h2><p className="text-sm text-slate-500">{d.code}</p></div>
                <div><Badge ok={d.active}>{d.active ? 'Active' : 'Inactive'}</Badge></div>
              </div>
              <div className="flex flex-wrap gap-2">
                {d.sizes.map((s) => (
                  <span key={s.size} className="rounded-xl bg-slate-100 px-3 py-2 text-sm dark:bg-slate-800">
                    <b>{s.size}</b>: {fmt(s.ratio)} · {fmt(s.meters_per_pc)} m
                  </span>
                ))}
              </div>
              <button className="btn btn-soft w-full" onClick={() => setEditing(d)}>Edit</button>
            </article>
          ))}
        </div>
      )}</Loader>
    </>
  );
}
