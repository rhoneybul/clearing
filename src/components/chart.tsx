import { useState } from 'react';
import { type LayoutChangeEvent, Text, View } from 'react-native';
import Svg, { Line, Path, Rect } from 'react-native-svg';

import { shortMoney } from '@/lib/finance/plan';
import type { YearRow } from '@/lib/finance/project';
import { C, S, T } from '@/lib/theme';

export interface Series {
  label: string;
  rows: YearRow[];
  colour: string;
  dashed?: boolean;
}

/**
 * Wealth over a lifetime: what's invested each year, one line per plan, with
 * any year the money runs short marked in red under the line. In today's
 * money. Drawn with react-native-svg, so the web and the apps draw the same.
 */
export function WealthChart({ series, height = 180, marks = [] }: { series: Series[]; height?: number; marks?: { year: number; label: string }[] }) {
  const [width, setWidth] = useState(0);
  const all = series.flatMap((s) => s.rows);
  if (!all.length) return null;
  const first = Math.min(...all.map((r) => r.year));
  const last = Math.max(...all.map((r) => r.year));
  const top = Math.max(1, ...all.map((r) => r.invested)) * 1.08;
  const x = (y: number) => ((y - first) / Math.max(1, last - first)) * width;
  const y = (v: number) => height - (Math.max(0, v) / top) * height;
  const short = new Set(series[0].rows.filter((r) => r.shortfall > 0).map((r) => r.year));
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const label = `${series.map((s) => `${s.label}: ${shortMoney(s.rows[0]?.invested ?? 0)} now, ${shortMoney(s.rows.at(-1)?.invested ?? 0)} in ${s.rows.at(-1)?.year}`).join('. ')}.${short.size ? ` Runs short in ${short.size} years.` : ''}`;
  return (
    <View style={{ gap: S.sm }} accessible accessibilityRole="image" accessibilityLabel={label}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={T.label}>{shortMoney(top / 1.08)}</Text>
        <Text style={T.label}>Today’s money</Text>
      </View>
      <View onLayout={onLayout} style={{ height }}>
        {width ? (
          <Svg width={width} height={height}>
            <Line x1={0} x2={width} y1={height - 0.5} y2={height - 0.5} stroke={C.line} strokeWidth={1} />
            {[...short].map((yr) => (
              <Rect key={yr} x={x(yr) - width / Math.max(1, last - first) / 2} y={0} width={Math.max(2, width / Math.max(1, last - first))} height={height} fill={C.shortSoft} />
            ))}
            {marks.map((m) => (
              <Line key={m.label} x1={x(m.year)} x2={x(m.year)} y1={0} y2={height} stroke={C.inkFaint} strokeWidth={1} strokeDasharray="2,4" />
            ))}
            {series.map((s) => (
              <Path
                key={s.label}
                d={s.rows.map((r, i) => `${i ? 'L' : 'M'}${x(r.year).toFixed(1)},${y(r.invested).toFixed(1)}`).join(' ')}
                stroke={s.colour}
                strokeWidth={2.5}
                strokeDasharray={s.dashed ? '6,5' : undefined}
                fill="none"
                strokeLinejoin="round"
              />
            ))}
          </Svg>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={T.label}>{first}</Text>
        <Text style={T.label}>{last}</Text>
      </View>
      {series.length > 1 || short.size ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
          {series.map((s) => (
            <Key key={s.label} colour={s.colour} label={s.label} dashed={s.dashed} />
          ))}
          {short.size ? <Key colour={C.short} label="Runs short" block /> : null}
        </View>
      ) : null}
    </View>
  );
}

function Key({ colour, label, dashed, block }: { colour: string; label: string; dashed?: boolean; block?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.xs }}>
      <View style={{ width: block ? 10 : 16, height: block ? 10 : 0, borderTopWidth: block ? 0 : 2.5, borderStyle: dashed ? 'dashed' : 'solid', borderColor: colour, backgroundColor: block ? colour : undefined, borderRadius: block ? 2 : 0 }} />
      <Text style={T.small}>{label}</Text>
    </View>
  );
}

/** A bar that fills to a share: an allowance used, progress to a number. */
export function Meter({ share, colour = C.accent, label }: { share: number; colour?: string; label: string }) {
  const s = Math.max(0, Math.min(1, share));
  return (
    <View style={{ height: 8, borderRadius: 999, backgroundColor: C.track, overflow: 'hidden' }} accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(s * 100) }}>
      <View style={{ width: `${s * 100}%`, height: '100%', backgroundColor: colour, borderRadius: 999 }} />
    </View>
  );
}
