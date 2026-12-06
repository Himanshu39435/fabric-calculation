import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

function Chart({ title, data }) {
  return (
    <div className="card">
      <h2 className="mb-3 font-bold">{title}</h2>
      {data.length ? (
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={data} margin={{ left: -15, right: 5 }}>
            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#94a3b8' }} />
            <YAxis tick={{ fontSize: 12, fill: '#94a3b8' }} allowDecimals={false} />
            <Tooltip contentStyle={{ background: '#0f172a', border: 0, borderRadius: 12, color: '#fff' }} itemStyle={{ color: '#fff' }} cursor={{ fillOpacity: 0.1 }} />
            <Legend />
            <Bar dataKey="completed" name="Completed pcs" stackId="a" fill="#10b981" />
            <Bar dataKey="pending" name="Pending pcs" stackId="a" fill="#f59e0b" />
          </BarChart>
        </ResponsiveContainer>
      ) : <p className="py-8 text-center text-slate-500">No data for these filters.</p>}
    </div>
  );
}

export default function Charts({ summary }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Chart title="By design" data={summary.byDesign} />
      <Chart title="By size" data={summary.bySize} />
      <div className="lg:col-span-2"><Chart title="By employee (top 15)" data={summary.byEmployee} /></div>
    </div>
  );
}
