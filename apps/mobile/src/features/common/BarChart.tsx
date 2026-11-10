import Svg, { G, Line, Rect, Text as SvgText } from "react-native-svg";
import { useTheme } from "@theme";

interface Props { data: { label: string; value: number }[]; height?: number; format?: (n: number) => string }

/** Minimal bar chart (no chart library): value labels on top, month labels below. */
export function BarChart({ data, height = 160, format = (n) => String(n) }: Props) {
  const t = useTheme();
  const W = 320, pad = { top: 22, bottom: 22, side: 6 };
  const max = Math.max(1, ...data.map((d) => d.value));
  const slot = (W - pad.side * 2) / Math.max(1, data.length);
  const bw = Math.min(26, slot * 0.6);
  const plot = height - pad.top - pad.bottom;
  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${W} ${height}`} accessibilityLabel={`Bar chart: ${data.map((d) => `${d.label} ${format(d.value)}`).join(", ")}`}>
      <Line x1={pad.side} x2={W - pad.side} y1={height - pad.bottom} y2={height - pad.bottom} stroke={t.colors.border} strokeWidth={1} />
      {data.map((d, i) => {
        const h = (d.value / max) * plot;
        const x = pad.side + i * slot + (slot - bw) / 2;
        return (
          <G key={d.label}>
            <Rect x={x} y={height - pad.bottom - h} width={bw} height={Math.max(2, h)} rx={5} fill={t.colors.primary} opacity={d.value ? 1 : 0.25} />
            {d.value > 0 && <SvgText x={x + bw / 2} y={height - pad.bottom - h - 5} fontSize={9} fill={t.colors.textSecondary} textAnchor="middle">{format(d.value)}</SvgText>}
            <SvgText x={x + bw / 2} y={height - 6} fontSize={9} fill={t.colors.textSecondary} textAnchor="middle">{d.label}</SvgText>
          </G>
        );
      })}
    </Svg>
  );
}
