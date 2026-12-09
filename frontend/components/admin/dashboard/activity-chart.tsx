"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import type { DashboardContent } from "@/content/dashboard-fr";
import type { DashboardSeriesKey } from "@/lib/dashboard-types";
import type { Locale } from "@/lib/locales";
import { curve, dayFormat, fill, intlLocale } from "./format";

type Series = { key: DashboardSeriesKey; values: number[] };
type Props = { locale: Locale; dates: string[]; series: Series[]; period: string; texts: DashboardContent["chart"] };

const HEIGHT = 280;
const MARGIN = { top: 16, right: 16, bottom: 30, left: 40 };
const color = (key: DashboardSeriesKey) => `var(--admin-series-${key})`;

/** Integer axis: at least four steps, so a single event does not fill the whole height. */
function scale(max: number) {
  if (max < 4) return { top: 4, step: 1 };
  const rough = max / 4, power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 5, 10].map(factor => factor * power).find(value => value >= rough)!);
  return { top: Math.ceil(max / step) * step, step };
}

/** Daily activity of several modules, with a legend that shows or hides each series. */
export function ActivityChart({ locale, dates, series, period, texts }: Props) {
  const frame = useRef<HTMLDivElement>(null), liveId = useId(), hintId = useId();
  const [width, setWidth] = useState(720);
  const [hidden, setHidden] = useState<DashboardSeriesKey[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const [announce, setAnnounce] = useState("");

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(260, Math.round(entry.contentRect.width))));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const number = useMemo(() => new Intl.NumberFormat(intlLocale(locale)), [locale]);
  const shortDay = useMemo(() => dayFormat(locale, { day: "numeric", month: "short" }), [locale]);
  const longDay = useMemo(() => dayFormat(locale, { weekday: "long", day: "numeric", month: "long" }), [locale]);

  const visible = series.filter(item => !hidden.includes(item.key));
  const count = dates.length;
  const plotWidth = width - MARGIN.left - MARGIN.right, plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const { top, step } = scale(Math.max(0, ...visible.flatMap(item => item.values)));
  const x = (index: number) => MARGIN.left + (count < 2 ? plotWidth / 2 : (index * plotWidth) / (count - 1));
  const y = (value: number) => MARGIN.top + plotHeight - (value / top) * plotHeight;
  const ticks = Array.from({ length: top / step + 1 }, (_, index) => index * step);
  const every = Math.ceil(count / Math.max(2, Math.floor(plotWidth / 64)));
  const empty = series.every(item => item.values.every(value => value === 0));
  const markers = count <= 14;

  const readout = (index: number) => `${longDay(dates[index])}. ${visible
    .map(item => `${texts.series[item.key]} ${number.format(item.values[index])}`).join(", ")}`;
  const move = (index: number, spoken = false) => {
    const next = Math.min(count - 1, Math.max(0, index));
    setActive(next);
    if (spoken) setAnnounce(readout(next));
  };
  const point = (event: PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const position = ((event.clientX - box.left) * width) / box.width;
    move(Math.round(((position - MARGIN.left) / Math.max(1, plotWidth)) * (count - 1)));
  };
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = active ?? count - 1;
    const targets: Record<string, number> = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: count - 1 };
    if (event.key in targets) { event.preventDefault(); move(targets[event.key], true); }
    else if (event.key === "Escape") setActive(null);
  };
  const toggle = (key: DashboardSeriesKey) =>
    setHidden(current => current.includes(key) ? current.filter(item => item !== key) : [...current, key]);
  // Shows one series alone, so the axis fits a small series; once isolated, shows every series again.
  const isolate = (key: DashboardSeriesKey) => setHidden(current => {
    const others = series.map(item => item.key).filter(item => item !== key);
    return others.every(item => current.includes(item)) ? [] : others;
  });
  // A click shows or hides a series; a double click, Shift + click or Shift + Enter isolates it.
  // The first click of a double click toggles the series, which the isolation then overrides.
  const choose = (key: DashboardSeriesKey, event: MouseEvent<HTMLButtonElement>) =>
    event.detail === 2 || event.shiftKey ? isolate(key) : toggle(key);
  // Keyboard clicks do not carry Shift in every browser: the key itself is read.
  const isolateKey = (key: DashboardSeriesKey, event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Enter" && event.shiftKey) { event.preventDefault(); isolate(key); }
  };

  return (
    <div className="activity-chart">
      {empty && <p className="activity-empty">{texts.empty}</p>}
      <div ref={frame} className="activity-plot" role="group" tabIndex={0} aria-label={texts.plot} aria-describedby={liveId}
        onKeyDown={keys} onFocus={() => active === null && move(count - 1, true)} onBlur={() => setActive(null)}>
        <svg viewBox={`0 0 ${width} ${HEIGHT}`} width="100%" aria-hidden="true" focusable="false">
          {ticks.map(tick => (
            <g key={tick} className="activity-grid">
              <line x1={MARGIN.left} x2={MARGIN.left + plotWidth} y1={y(tick)} y2={y(tick)} />
              <text x={MARGIN.left - 10} y={y(tick)} dy="0.32em" textAnchor="end">{number.format(tick)}</text>
            </g>
          ))}
          {dates.map((day, index) => (count - 1 - index) % every === 0 && (
            <text key={day} className="activity-axis" x={x(index)} y={HEIGHT - 8}
              textAnchor={index === 0 && count > 1 ? "start" : index === count - 1 && count > 1 ? "end" : "middle"}>
              {shortDay(day)}
            </text>
          ))}
          {active !== null && <line className="activity-crosshair" x1={x(active)} x2={x(active)} y1={MARGIN.top} y2={MARGIN.top + plotHeight} />}
          {visible.map(item => (
            <g key={item.key} style={{ color: color(item.key) }}>
              <path className="activity-line" d={curve(item.values.map((value, index) => [x(index), y(value)]))} />
              {item.values.map((value, index) => (markers || index === active) && (
                <circle key={index} className="activity-marker" cx={x(index)} cy={y(value)} r={index === active ? 5 : 4} />
              ))}
            </g>
          ))}
          {!visible.length && <text className="activity-axis" x={MARGIN.left + plotWidth / 2} y={MARGIN.top + plotHeight / 2} textAnchor="middle">{texts.noSeries}</text>}
          <rect className="activity-hit" x={MARGIN.left - 12} y={MARGIN.top} width={plotWidth + 24} height={plotHeight}
            onPointerMove={point} onPointerLeave={() => setActive(null)} />
        </svg>
        {active !== null && visible.length > 0 && (
          <div className="activity-tooltip" aria-hidden="true"
            style={x(active) > width * 0.6 ? { right: width - x(active) + 14 } : { left: x(active) + 14 }}>
            <p className="activity-tooltip-date">{longDay(dates[active])}</p>
            <ul>
              {visible.map(item => (
                <li key={item.key}>
                  <span className="activity-key" style={{ color: color(item.key) }} />
                  <strong>{number.format(item.values[active])}</strong>
                  <span>{texts.series[item.key]}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <p id={liveId} className="visually-hidden" aria-live="polite">{announce}</p>
      </div>
      {series.length > 1 && (
        <ul className="activity-legend" aria-label={texts.legend}>
          {series.map(item => (
            <li key={item.key}>
              <button type="button" aria-pressed={!hidden.includes(item.key)} aria-describedby={hintId}
                onClick={event => choose(item.key, event)} onKeyDown={event => isolateKey(item.key, event)}>
                <span className="activity-key" style={{ color: color(item.key) }} />
                {texts.short[item.key]} ({number.format(item.values.reduce((sum, value) => sum + value, 0))})
              </button>
            </li>
          ))}
        </ul>
      )}
      {series.length > 1 && <p id={hintId} className="activity-legend-hint">{texts.isolate}</p>}
      <details className="activity-table">
        <summary>{texts.table}</summary>
        <div className="activity-table-scroll" tabIndex={0}>
          <table>
            <caption>{fill(texts.caption, { period })}</caption>
            <thead>
              <tr><th scope="col">{texts.date}</th>{series.map(item => <th key={item.key} scope="col">{texts.series[item.key]}</th>)}</tr>
            </thead>
            <tbody>
              {dates.map((day, index) => (
                <tr key={day}>
                  <th scope="row">{longDay(day)}</th>
                  {series.map(item => <td key={item.key}>{number.format(item.values[index])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
