"use client";

import { useId } from "react";

export interface BarChartDatum {
  label: string;
  shortLabel?: string;
  value: number;
  secondaryValue?: number;
  hint?: string;
}

export interface BarChartProps {
  title: string;
  subtitle?: string;
  data: BarChartDatum[];
  valueUnit?: string;
  height?: number;
}

export interface LineChartDatum {
  label: string;
  value: number;
  hint?: string;
}

export interface LineChartProps {
  title: string;
  subtitle?: string;
  data: LineChartDatum[];
  valueUnit?: string;
  height?: number;
}

function formatMetricValue(value: number, unit?: string): string {
  const formatted = Number.isInteger(value)
    ? value.toLocaleString("vi-VN")
    : value.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
  if (!unit) return formatted;
  return unit.startsWith("%") ? `${formatted}${unit}` : `${formatted}${unit}`;
}

function formatAxisTick(value: number, unit?: string): string {
  if (Math.abs(value) >= 1000) {
    const compact = (value / 1000).toLocaleString("vi-VN", {
      maximumFractionDigits: value >= 10000 ? 0 : 1,
    });
    return unit === "%" ? `${compact}k%` : `${compact}k`;
  }
  const rounded = Math.round(value);
  return unit === "%" ? `${rounded}%` : rounded.toLocaleString("vi-VN");
}

function truncateLabel(text: string, maxChars: number): string {
  const clean = text.trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(3, maxChars - 1)).trimEnd()}…`;
}

function wrapSvgLabel(
  text: string,
  maxCharsPerLine: number,
  maxLines = 2,
): string[] {
  const clean = text.trim().replace(/\s+/g, " ");
  if (!clean) return [""];
  if (clean.length <= maxCharsPerLine) return [clean];

  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    if (!current) {
      current = word;
      continue;
    }
    if (`${current} ${word}`.length <= maxCharsPerLine) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }

  const usedWordsCount = lines
    .join(" ")
    .split(" ")
    .filter(Boolean).length;
  const remaining =
    lines.length === maxLines - 1
      ? words.slice(usedWordsCount).join(" ")
      : current;

  if (remaining) {
    lines.push(truncateLabel(remaining, maxCharsPerLine));
  }

  return lines.slice(0, maxLines);
}

function niceCeil(rawMax: number, isPercent: boolean): number {
  if (rawMax <= 0) return isPercent ? 100 : 10;
  if (isPercent && rawMax <= 100) return 100;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const normalized = rawMax / magnitude;
  let nice = 10;
  if (normalized <= 1) nice = 1;
  else if (normalized <= 1.5) nice = 1.5;
  else if (normalized <= 2) nice = 2;
  else if (normalized <= 3) nice = 3;
  else if (normalized <= 4) nice = 4;
  else if (normalized <= 5) nice = 5;
  else if (normalized <= 6) nice = 6;
  else if (normalized <= 8) nice = 8;
  return Math.ceil(nice * magnitude);
}

export function BarChart({
  title,
  subtitle,
  data,
  valueUnit = "",
  height = 270,
}: BarChartProps) {
  const uid = useId().replace(/:/g, "");
  const barGradId = `bar-grad-${uid}`;
  const barTopGradId = `bar-top-grad-${uid}`;
  const secondaryGradId = `bar-sec-grad-${uid}`;

  const width = Math.max(620, data.length * 104 + 116);
  const padTop = 36;
  const padRight = 36;
  const padBottom = 68;
  const padLeft = 60;
  const svgHeight = Math.max(height, 290);
  const plotW = width - padLeft - padRight;
  const plotH = Math.max(130, svgHeight - padTop - padBottom);

  const isPercent = valueUnit.trim() === "%";
  const maxVal = data.reduce((m, d) => Math.max(m, d.value), 0);
  const yMax = niceCeil(maxVal, isPercent);
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const hasSecondary = data.some((d) => typeof d.secondaryValue === "number");
  const maxSecondary = hasSecondary
    ? Math.max(
        1,
        data.reduce((m, d) => Math.max(m, d.secondaryValue ?? 0), 0),
      )
    : 1;

  const slotW = data.length > 0 ? plotW / data.length : plotW;
  const barW = Math.min(48, Math.max(20, slotW * 0.48));
  const maxCharsPerLine = data.length >= 9 ? 11 : data.length >= 7 ? 12 : 14;

  return (
    <div className="chart-card">
      <div className="chart-header">
        <div>
          <h3 className="chart-title">{title}</h3>
          {subtitle && <p className="muted chart-subtitle">{subtitle}</p>}
        </div>
        {hasSecondary && (
          <div className="chart-legend" aria-hidden="true">
            <span className="chart-legend-item">
              <span className="chart-swatch primary" />
              Chỉ số chính
            </span>
            <span className="chart-legend-item">
              <span className="chart-swatch secondary" />
              Tương tác phụ
            </span>
          </div>
        )}
      </div>

      {data.length === 0 ? (
        <p className="muted chart-empty">Chưa có dữ liệu biểu đồ.</p>
      ) : (
        <div className="chart-svg-wrap">
          <svg
            role="img"
            aria-label={title}
            viewBox={`0 0 ${width} ${svgHeight}`}
            className="chart-svg"
            preserveAspectRatio="xMidYMid meet"
          >
            <defs>
              <linearGradient id={barGradId} x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#0e4bbd" />
                <stop offset="100%" stopColor="#02aafa" />
              </linearGradient>
              <linearGradient id={barTopGradId} x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#0e4bbd" />
                <stop offset="65%" stopColor="#02aafa" />
                <stop offset="100%" stopColor="#38e2f7" />
              </linearGradient>
              <linearGradient id={secondaryGradId} x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="rgba(56, 226, 247, 0.18)" />
                <stop offset="100%" stopColor="rgba(56, 226, 247, 0.72)" />
              </linearGradient>
            </defs>

            {/* Horizontal gridlines & y-axis labels */}
            {ticks.map((ratio) => {
              const y = padTop + plotH - ratio * plotH;
              const val = yMax * ratio;
              return (
                <g key={ratio}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    className={
                      ratio === 0 ? "chart-baseline" : "chart-gridline"
                    }
                  />
                  <text
                    x={padLeft - 10}
                    y={y + 4}
                    textAnchor="end"
                    className="chart-axis-text"
                  >
                    {formatAxisTick(val, valueUnit.trim())}
                  </text>
                </g>
              );
            })}

            {/* Bars */}
            {data.map((datum, idx) => {
              const cx = padLeft + slotW * idx + slotW / 2;
              const barH = Math.max(
                datum.value > 0 ? 4 : 0,
                (datum.value / yMax) * plotH,
              );
              const x = cx - barW / 2;
              const y = padTop + plotH - barH;
              const labelLines = wrapSvgLabel(
                datum.shortLabel || datum.label,
                maxCharsPerLine,
                2,
              );
              const isPeak = maxVal > 0 && datum.value === maxVal;
              const tooltipParts = [
                `${datum.label}: ${formatMetricValue(datum.value, valueUnit)}`,
              ];
              if (datum.hint) tooltipParts.push(datum.hint);

              const secH =
                typeof datum.secondaryValue === "number" && datum.secondaryValue > 0
                  ? Math.max(4, (datum.secondaryValue / maxSecondary) * (plotH * 0.85))
                  : 0;

              return (
                <g key={`${datum.label}-${idx}`} className="chart-bar-group">
                  <title>{tooltipParts.join(" · ")}</title>
                  {hasSecondary && secH > 0 && (
                    <rect
                      x={x + barW + 3}
                      y={padTop + plotH - secH}
                      width={6}
                      height={secH}
                      rx={3}
                      fill={`url(#${secondaryGradId})`}
                    />
                  )}
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={barH}
                    rx={6}
                    fill={`url(#${isPeak ? barTopGradId : barGradId})`}
                    className="chart-bar-rect"
                  />
                  {barH >= 6 && (
                    <rect
                      x={x + 2}
                      y={y}
                      width={Math.max(0, barW - 4)}
                      height={2.5}
                      rx={1.5}
                      fill="#38e2f7"
                      opacity={isPeak ? 1 : 0.72}
                    />
                  )}
                  <text
                    x={cx}
                    y={Math.max(16, y - 8)}
                    textAnchor="middle"
                    className="chart-value-text"
                  >
                    {formatMetricValue(datum.value, valueUnit)}
                  </text>
                  <text
                    x={cx}
                    y={padTop + plotH + 22}
                    textAnchor="middle"
                    className="chart-axis-text chart-x-label"
                  >
                    {labelLines.map((line, lineIdx) => (
                      <tspan
                        key={lineIdx}
                        x={cx}
                        dy={lineIdx === 0 ? 0 : 15}
                      >
                        {line}
                      </tspan>
                    ))}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
}

function buildSmoothPath(
  points: { x: number; y: number }[],
  minY: number,
  maxY: number,
): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) {
    return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
  }
  const clampY = (y: number) => Math.max(minY, Math.min(maxY, y));
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = clampY(p1.y + (p2.y - p0.y) / 6);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = clampY(p2.y - (p3.y - p1.y) / 6);
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export function LineChart({
  title,
  subtitle,
  data,
  valueUnit = "",
  height = 270,
}: LineChartProps) {
  const uid = useId().replace(/:/g, "");
  const lineGradId = `line-grad-${uid}`;
  const areaGradId = `area-grad-${uid}`;

  const width = Math.max(660, data.length * 112 + 128);
  const padTop = 38;
  const padRight = 64;
  const padBottom = 68;
  const padLeft = 64;
  const svgHeight = Math.max(height, 290);
  const plotW = width - padLeft - padRight;
  const plotH = Math.max(130, svgHeight - padTop - padBottom);
  const baselineY = padTop + plotH;

  const isPercent = valueUnit.trim() === "%";
  const maxVal = data.reduce((m, d) => Math.max(m, d.value), 0);
  const yMax = niceCeil(maxVal, isPercent);
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const maxCharsPerLine = data.length >= 9 ? 11 : data.length >= 7 ? 12 : 14;

  const points = data.map((datum, idx) => {
    const x =
      data.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (data.length - 1)) * plotW;
    const y = baselineY - (Math.max(0, datum.value) / yMax) * plotH;
    return { x, y, datum };
  });

  const linePath = buildSmoothPath(points, padTop, baselineY);
  const areaPath =
    points.length >= 2
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${baselineY.toFixed(1)} L ${points[0].x.toFixed(1)} ${baselineY.toFixed(1)} Z`
      : "";

  return (
    <div className="chart-card">
      <div className="chart-header">
        <div>
          <h3 className="chart-title">{title}</h3>
          {subtitle && <p className="muted chart-subtitle">{subtitle}</p>}
        </div>
      </div>

      {data.length === 0 ? (
        <p className="muted chart-empty">Chưa có dữ liệu biểu đồ.</p>
      ) : (
        <div className="chart-svg-wrap">
          <svg
            role="img"
            aria-label={title}
            viewBox={`0 0 ${width} ${svgHeight}`}
            className="chart-svg"
            preserveAspectRatio="xMidYMid meet"
          >
            <defs>
              <linearGradient id={lineGradId} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#0e4bbd" />
                <stop offset="55%" stopColor="#02aafa" />
                <stop offset="100%" stopColor="#38e2f7" />
              </linearGradient>
              <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#02aafa" stopOpacity="0.34" />
                <stop offset="70%" stopColor="#0e4bbd" stopOpacity="0.1" />
                <stop offset="100%" stopColor="#0e4bbd" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Horizontal gridlines */}
            {ticks.map((ratio) => {
              const y = baselineY - ratio * plotH;
              const val = yMax * ratio;
              return (
                <g key={ratio}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    className={
                      ratio === 0 ? "chart-baseline" : "chart-gridline"
                    }
                  />
                  <text
                    x={padLeft - 10}
                    y={y + 4}
                    textAnchor="end"
                    className="chart-axis-text"
                  >
                    {formatAxisTick(val, valueUnit.trim())}
                  </text>
                </g>
              );
            })}

            {/* Area fill */}
            {areaPath && <path d={areaPath} fill={`url(#${areaGradId})`} />}

            {/* Main smooth stroke */}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke={`url(#${lineGradId})`}
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Data points & labels */}
            {points.map(({ x, y, datum }, idx) => {
              const tooltipParts = [
                `${datum.label}: ${formatMetricValue(datum.value, valueUnit)}`,
              ];
              if (datum.hint) tooltipParts.push(datum.hint);

              const labelLines = wrapSvgLabel(datum.label, maxCharsPerLine, 2);

              return (
                <g key={`${datum.label}-${idx}`} className="chart-point-group">
                  <title>{tooltipParts.join(" · ")}</title>
                  <line
                    x1={x}
                    y1={y}
                    x2={x}
                    y2={baselineY}
                    className="chart-drop-guide"
                  />
                  <circle
                    cx={x}
                    cy={y}
                    r={8}
                    fill="#38e2f7"
                    opacity={0.22}
                    className="chart-point-halo"
                  />
                  <circle
                    cx={x}
                    cy={y}
                    r={4.2}
                    className="chart-point-dot"
                  />
                  <text
                    x={x}
                    y={Math.max(16, y - 12)}
                    textAnchor="middle"
                    className="chart-value-text"
                  >
                    {formatMetricValue(datum.value, valueUnit)}
                  </text>
                  <text
                    x={x}
                    y={baselineY + 22}
                    textAnchor="middle"
                    className="chart-axis-text chart-x-label"
                  >
                    {labelLines.map((line, lineIdx) => (
                      <tspan
                        key={lineIdx}
                        x={x}
                        dy={lineIdx === 0 ? 0 : 15}
                      >
                        {line}
                      </tspan>
                    ))}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
}
