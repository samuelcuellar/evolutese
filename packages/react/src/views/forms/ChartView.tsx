import {
  ResponsiveContainer as ResponsiveContainerType,
  CartesianGrid as CartesianGridType,
  Tooltip as TooltipType,
  XAxis as XAxisType,
  YAxis as YAxisType,
  Legend as LegendType,
  BarChart as BarChartType,
  Bar as BarType,
  LineChart as LineChartType,
  Line as LineType,
} from "recharts";

const ResponsiveContainer = ResponsiveContainerType as any;
const CartesianGrid = CartesianGridType as any;
const Tooltip = TooltipType as any;
const XAxis = XAxisType as any;
const YAxis = YAxisType as any;
const Legend = LegendType as any;
const BarChart = BarChartType as any;
const Bar = BarType as any;
const LineChart = LineChartType as any;
const Line = LineType as any;
import type { DynamicViewSchema, SchemaData } from "../types";

interface ChartViewProps {
  schema: DynamicViewSchema;
  data?: SchemaData;
}

export function ChartView({ schema, data }: ChartViewProps) {
  const dataset = Array.isArray(data)
    ? data
    : Array.isArray((data as any)?.rows)
      ? ((data as any)?.rows as Record<string, any>[])
      : [];

  const chartConfig = schema.view?.chart;
  const chartType = chartConfig?.type ?? "bar";
  const xKey = chartConfig?.xKey ?? "label";
  const yKey = chartConfig?.yKey ?? chartConfig?.valueKey ?? "value";

  const EmptyState = () => (
    <div className="flex h-56 items-center justify-center rounded-3xl border border-dashed border-slate-200">
      <p className="text-sm text-slate-500">No data available for this chart.</p>
    </div>
  );

  return (
    <div className="space-y-4 rounded-3xl border border-slate-100 bg-white p-6 shadow-lg">
      {schema.title && <h2 className="text-xl font-semibold text-slate-900">{schema.title}</h2>}
      {!dataset.length ? (
        <EmptyState />
      ) : (
        <ResponsiveContainer width="100%" height={360}>
          {chartType === "line" ? (
            <LineChart data={dataset}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey={xKey} />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey={yKey} stroke="#0f172a" strokeWidth={3} dot={false} />
            </LineChart>
          ) : (
            <BarChart data={dataset}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey={xKey} />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey={yKey} fill="#0f172a" radius={[12, 12, 0, 0]} />
            </BarChart>
          )}
        </ResponsiveContainer>
      )}
    </div>
  );
}
