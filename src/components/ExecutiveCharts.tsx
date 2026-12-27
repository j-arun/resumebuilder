import { Camera } from 'lucide-react';
import type {
  ExperienceBreakdown,
  RoleExperienceBreakdown,
} from '@/src/lib/analytics';

interface ProfilePhotoFrameProps {
  photoDataUrl?: string | null;
  fullName?: string | null;
  accentColor: string;
  size?: 'md' | 'lg';
  darkSurface?: boolean;
  flush?: boolean;
  interactiveUpload?: boolean;
  onUploadClick?: () => void;
}

export function ProfilePhotoFrame({
  photoDataUrl,
  fullName,
  accentColor,
  size = 'md',
  darkSurface = false,
  flush = false,
  interactiveUpload = false,
  onUploadClick,
}: ProfilePhotoFrameProps) {
  const dim = flush
    ? size === 'lg'
      ? 'self-stretch w-[112px] min-h-[104px]'
      : 'self-stretch w-[96px] min-h-[92px]'
    : size === 'lg'
      ? 'h-28 w-28'
      : 'h-24 w-24';

  if (photoDataUrl) {
    if (flush) {
      return (
        <div
          className={`relative flex-1 min-w-[112px] self-stretch flex items-stretch justify-end overflow-hidden rounded-none border-0 ring-0 ${
            size === 'lg' ? 'min-h-[112px]' : 'min-h-[96px]'
          }`}
        >
          <img
            src={photoDataUrl}
            alt={fullName ? `${fullName} portrait` : 'Candidate portrait'}
            className="absolute inset-y-0 right-0 h-full w-auto max-w-full object-contain object-right block"
          />
          {interactiveUpload && onUploadClick && (
            <button
              type="button"
              onClick={onUploadClick}
              className="no-print absolute inset-y-0 right-0 w-full flex items-center justify-end pr-6 bg-slate-900/45 text-[11px] font-medium text-white opacity-0 hover:opacity-100 transition-opacity"
            >
              Change photo
            </button>
          )}
        </div>
      );
    }

    return (
      <div
        className={`relative shrink-0 overflow-hidden ${dim} rounded-md`}
      >
        <img
          src={photoDataUrl}
          alt={fullName ? `${fullName} portrait` : 'Candidate portrait'}
          className="h-full w-full object-cover object-top block"
        />
        {interactiveUpload && onUploadClick && (
          <button
            type="button"
            onClick={onUploadClick}
            className="no-print absolute inset-0 flex items-center justify-center bg-slate-900/55 text-[10px] font-medium text-white opacity-0 hover:opacity-100 transition-opacity"
          >
            Change photo
          </button>
        )}
      </div>
    );
  }

  if (!interactiveUpload) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={onUploadClick}
      className={`no-print flex shrink-0 flex-col items-center justify-center gap-1 border border-dashed text-[10px] font-medium transition-colors ${dim} ${
        flush ? 'rounded-none' : 'rounded-md'
      } ${
        darkSurface
          ? 'border-white/25 bg-white/5 text-white/75 hover:bg-white/10'
          : 'border-slate-300 bg-slate-50 text-slate-500 hover:border-slate-400 hover:bg-slate-100'
      }`}
      style={!darkSurface ? { borderColor: `${accentColor}55` } : undefined}
    >
      <Camera className="h-4 w-4 opacity-75" />
      <span>Add photo</span>
    </button>
  );
}

interface ExperienceDonutChartProps {
  breakdown: ExperienceBreakdown;
  accentColor: string;
}

export function ExperienceDonutChart({
  breakdown,
}: ExperienceDonutChartProps) {
  const radius = 38;
  const strokeWidth = 13;
  const circumference = 2 * Math.PI * radius;
  const visibleSegs = breakdown.segments.slice(0, 4);
  const total =
    visibleSegs.reduce((acc, s) => acc + Math.max(0, s.years), 0) || 1;

  let offsetAcc = 0;

  return (
    <div className="flex items-center gap-4">
      <div className="relative h-24 w-24 shrink-0">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth={strokeWidth}
          />
          {visibleSegs.map((seg, i) => {
            const frac = seg.years / total;
            const dash = Math.max(0, frac * circumference);
            const offset = -offsetAcc;
            offsetAcc += dash;
            return (
              <circle
                key={`${seg.company}-${i}`}
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={strokeWidth}
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={offset}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
          <span className="text-sm font-bold text-slate-900 tabular-nums">
            {breakdown.spanYears}y
          </span>
          <span className="mt-0.5 text-[8.5px] font-medium text-slate-500 uppercase tracking-wide">
            total
          </span>
        </div>
      </div>

      <ul className="min-w-0 flex-1 space-y-1.5">
        {visibleSegs.map((seg, i) => (
          <li
            key={`${seg.company}-legend-${i}`}
            className="flex items-center justify-between gap-2 text-[10.5px]"
          >
            <span className="flex items-center gap-1.5 min-w-0">
              <span
                className="h-2.5 w-2.5 rounded-[2px] shrink-0"
                style={{ backgroundColor: seg.color }}
              />
              <span className="truncate font-medium text-slate-800">
                {seg.company}
              </span>
            </span>
            <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
              {seg.years}y · {seg.pct}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface CareerTimelineChartProps {
  breakdown?: ExperienceBreakdown | null;
  roleBreakdown?: RoleExperienceBreakdown | null;
  mode?: 'role' | 'company';
  focusRole?: string | null;
}

export function CareerTimelineChart({
  breakdown,
  roleBreakdown,
  mode = roleBreakdown ? 'role' : 'company',
  focusRole,
}: CareerTimelineChartProps) {
  const useRoleMode = mode === 'role' && Boolean(roleBreakdown);

  const normalizedFocus = (focusRole || '').trim().toLowerCase();

  type PlotRow = {
    key: string;
    primary: string;
    secondary: string;
    startYear: number;
    endYear: number;
    years: number;
    pct?: number;
    color: string;
    isCurrent: boolean;
    dimmed: boolean;
  };

  let rows: PlotRow[] = [];
  let min = 2020;
  let max = 2025;

  if (useRoleMode && roleBreakdown) {
    let list = roleBreakdown.rolesByTimeline.slice(0, 4);
    if (normalizedFocus) {
      const found = roleBreakdown.rolesByTimeline.find(
        (r) =>
          r.role.trim().toLowerCase() === normalizedFocus ||
          r.key === normalizedFocus
      );
      if (found && !list.some((r) => r.key === found.key)) {
        list = [found, ...list.slice(0, 3)];
      }
    }
    rows = list.map((r) => {
      const orgHint =
        r.companies.length === 1
          ? r.companies[0]
          : r.companies.length > 1
            ? `${r.companies.length} orgs`
            : '';
      const isMatch =
        !normalizedFocus ||
        r.role.trim().toLowerCase() === normalizedFocus ||
        r.key === normalizedFocus;
      return {
        key: r.key,
        primary: r.role,
        secondary: orgHint,
        startYear: r.startYear,
        endYear: r.endYear,
        years: r.years,
        pct: r.pct,
        color: r.color,
        isCurrent: r.isCurrent,
        dimmed: Boolean(normalizedFocus) && !isMatch,
      };
    });
    min = roleBreakdown.minYear;
    max = Math.max(roleBreakdown.maxYear + 1, min + 1);
  } else if (breakdown) {
    rows = breakdown.segments.slice(0, 4).map((seg, i) => ({
      key: `${seg.company}-${i}`,
      primary: seg.company,
      secondary: seg.role && seg.role !== 'Role' ? seg.role : '',
      startYear: seg.startYear,
      endYear: seg.endYear,
      years: seg.years,
      pct: seg.pct,
      color: seg.color,
      isCurrent: seg.isCurrent,
      dimmed: false,
    }));
    min = breakdown.minYear;
    max = Math.max(breakdown.maxYear + 1, min + 1);
  }

  if (rows.length === 0) {
    return (
      <p className="text-[10.5px] italic text-slate-400">
        Add role titles and dates in Experience to render the tenure timeline.
      </p>
    );
  }

  const span = max - min;
  const mid = Math.round((min + max) / 2);

  // Pick up to 5 clean tick years including start & end
  const tickCount = Math.min(4, Math.max(2, span));
  const ticks: number[] = [];
  for (let i = 0; i <= tickCount; i++) {
    const yr = Math.round(min + (span * i) / tickCount);
    if (!ticks.includes(yr)) ticks.push(yr);
  }
  if (!ticks.includes(max)) ticks.push(max);

  const svgW = 300;
  const rowH = 26;
  const topPad = 4;
  const axisY = topPad + rows.length * rowH + 2;
  const svgH = axisY + 14;

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label={`Career tenure timeline from ${min} to ${max}`}
      >
        {/* Subtle vertical year gridlines */}
        {ticks.map((yr) => {
          const tx = ((yr - min) / span) * svgW;
          return (
            <line
              key={`grid-${yr}`}
              x1={tx}
              y1={0}
              x2={tx}
              y2={axisY}
              stroke="#e2e8f0"
              strokeWidth="0.75"
              strokeDasharray={yr === min || yr === max ? undefined : '2 2'}
            />
          );
        })}

        {/* Rows: role (or company) label + duration + rounded Gantt bar */}
        {rows.map((seg, i) => {
          const ry = topPad + i * rowH;
          const barY = ry + 11;
          const barH = 8.5;
          const startX = Math.max(0, ((seg.startYear - min) / span) * svgW);
          const endX = Math.min(
            svgW,
            ((Math.max(seg.endYear + 1, seg.startYear + 0.5) - min) / span) * svgW
          );
          const barW = Math.max(18, endX - startX);
          const clampedX = startX + barW > svgW ? svgW - barW : startX;
          const primaryLabel =
            seg.primary.length > 26
              ? `${seg.primary.slice(0, 24)}…`
              : seg.primary;
          const secondaryShort =
            seg.secondary
              ? seg.secondary.length > 18
                ? ` · ${seg.secondary.slice(0, 16)}…`
                : ` · ${seg.secondary}`
              : '';
          const yrsLabel = seg.years === 1 ? '1 yr' : `${seg.years} yrs`;

          return (
            <g
              key={`${seg.key}-tl-${i}`}
              opacity={seg.dimmed ? 0.36 : 1}
            >
              <text
                x={0}
                y={ry + 7.5}
                fontSize="8.5"
                fontWeight="600"
                fill="#0f172a"
                fontFamily="inherit"
              >
                {primaryLabel}
                {secondaryShort && (
                  <tspan fontWeight="400" fill="#64748b" fontSize="7.4">
                    {secondaryShort}
                  </tspan>
                )}
              </text>
              <text
                x={svgW}
                y={ry + 7.5}
                fontSize="8"
                fontWeight="600"
                fill="#334155"
                textAnchor="end"
                fontFamily="inherit"
              >
                {yrsLabel}
              </text>

              {/* Background track */}
              <rect
                x={0}
                y={barY}
                width={svgW}
                height={barH}
                rx={2.5}
                ry={2.5}
                fill="#eef2f6"
              />
              {/* Tenure segment bar */}
              <rect
                x={clampedX}
                y={barY}
                width={barW}
                height={barH}
                rx={2.5}
                ry={2.5}
                fill={seg.color}
              />
              {/* Subtle white dot indicator for current role */}
              {seg.isCurrent && (
                <circle
                  cx={clampedX + barW - 4.25}
                  cy={barY + barH / 2}
                  r={1.7}
                  fill="#ffffff"
                  fillOpacity="0.9"
                />
              )}
            </g>
          );
        })}

        {/* Baseline axis */}
        <line
          x1={0}
          y1={axisY}
          x2={svgW}
          y2={axisY}
          stroke="#cbd5e1"
          strokeWidth="0.8"
        />

        {/* Tick labels */}
        {ticks.map((yr, idx) => {
          const tx = ((yr - min) / span) * svgW;
          const anchor =
            idx === 0 ? 'start' : idx === ticks.length - 1 ? 'end' : 'middle';
          const label = ticks.length <= 2 && idx === 1 ? `${max}` : String(yr);
          return (
            <g key={`tick-${yr}`}>
              <line
                x1={tx}
                y1={axisY}
                x2={tx}
                y2={axisY + 2.5}
                stroke="#94a3b8"
                strokeWidth="0.8"
              />
              <text
                x={tx}
                y={axisY + 10.5}
                fontSize="7.4"
                fill="#64748b"
                textAnchor={anchor}
                fontFamily="inherit"
              >
                {label}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="sr-only">
        {min}–{mid}–{max}
      </div>
    </div>
  );
}

interface SkillsYearsBarChartProps {
  skills: Array<{ name: string; years: number }>;
  accentColor: string;
}

export function SkillsYearsBarChart({
  skills,
  accentColor,
}: SkillsYearsBarChartProps) {
  if (skills.length === 0) {
    return (
      <p className="text-[10.5px] italic text-slate-400">
        Add years per skill in the design panel to render this chart.
      </p>
    );
  }

  const maxYears = Math.max(1, ...skills.map((s) => s.years));

  return (
    <div className="space-y-1.5">
      {skills.slice(0, 8).map((skill) => {
        const widthPct = Math.max(10, Math.round((skill.years / maxYears) * 100));
        return (
          <div
            key={skill.name}
            className="grid grid-cols-[100px_1fr_36px] items-center gap-2 text-[10.5px]"
          >
            <span className="truncate font-medium text-slate-800">
              {skill.name}
            </span>
            <svg viewBox="0 0 100 10" preserveAspectRatio="none" className="h-2.5 w-full">
              <rect x={0} y={0} width={100} height={10} rx={2} fill="#eef2f6" />
              <rect x={0} y={0} width={widthPct} height={10} rx={2} fill={accentColor} />
            </svg>
            <span className="text-[10px] text-slate-600 tabular-nums text-right">
              {skill.years}y
            </span>
          </div>
        );
      })}
    </div>
  );
}

interface GenericChartProps {
  items: Array<{
    label: string;
    value: number;
    displayValue: string;
    color: string;
  }>;
  totalLabel?: string;
  totalValue?: string;
  emptyText: string;
  focusLabel?: string | null;
}

/**
 * True solid filled Pie Chart with distinct colored wedges for each skill/segment.
 */
export function GenericSolidPieChart({
  items,
  emptyText,
  focusLabel,
}: GenericChartProps) {
  if (items.length === 0) {
    return <p className="text-[10.5px] italic text-slate-400">{emptyText}</p>;
  }

  const focusNorm = (focusLabel || '').trim().toLowerCase();
  const sliceItems = items.slice(0, 4);
  const total = sliceItems.reduce((acc, i) => acc + Math.max(0, i.value), 0) || 1;
  const cx = 50;
  const cy = 50;
  const r = 46;

  let currentAngle = -Math.PI / 2;

  const slices = sliceItems.map((item) => {
    const val = Math.max(0, item.value);
    const angle = (val / total) * Math.PI * 2;
    const startAngle = currentAngle;
    const endAngle = currentAngle + angle;
    currentAngle = endAngle;

    if (sliceItems.length === 1 || angle >= Math.PI * 1.999) {
      return { item, fullCircle: true, d: '' };
    }

    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    const largeArcFlag = angle > Math.PI ? 1 : 0;

    const d = [
      `M ${cx} ${cy}`,
      `L ${x1.toFixed(2)} ${y1.toFixed(2)}`,
      `A ${r} ${r} 0 ${largeArcFlag} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`,
      'Z',
    ].join(' ');

    return { item, fullCircle: false, d };
  });

  return (
    <div className="flex items-center gap-4">
      <div className="h-[104px] w-[104px] shrink-0">
        <svg viewBox="0 0 100 100" className="h-full w-full">
          {slices.map((s, idx) => {
            const dimmed =
              Boolean(focusNorm) &&
              s.item.label.trim().toLowerCase() !== focusNorm;
            return s.fullCircle ? (
              <circle
                key={`${s.item.label}-${idx}`}
                cx={cx}
                cy={cy}
                r={r}
                fill={s.item.color}
                opacity={dimmed ? 0.35 : 1}
              />
            ) : (
              <path
                key={`${s.item.label}-${idx}`}
                d={s.d}
                fill={s.item.color}
                opacity={dimmed ? 0.35 : 1}
                stroke="#ffffff"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            );
          })}
        </svg>
      </div>

      <ul className="min-w-0 flex-1 space-y-1.5">
        {sliceItems.map((item, i) => {
          const dimmed =
            Boolean(focusNorm) && item.label.trim().toLowerCase() !== focusNorm;
          return (
            <li
              key={`${item.label}-pie-leg-${i}`}
              className={`flex items-center justify-between gap-2 text-[10px] ${
                dimmed ? 'opacity-45' : ''
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span className="truncate font-medium text-slate-800">
                  {item.label}
                </span>
              </span>
              <span className="text-[9.5px] text-slate-500 tabular-nums shrink-0">
                {item.displayValue}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function GenericPieChart({
  items,
  totalLabel,
  totalValue,
  emptyText,
  focusLabel,
}: GenericChartProps) {
  if (items.length === 0) {
    return <p className="text-[10.5px] italic text-slate-400">{emptyText}</p>;
  }

  const focusNorm = (focusLabel || '').trim().toLowerCase();
  const radius = 38;
  const strokeWidth = 14;
  const circumference = 2 * Math.PI * radius;
  const visibleItems = items.slice(0, 4);
  const total =
    visibleItems.reduce((acc, i) => acc + Math.max(0, i.value), 0) || 1;
  let offsetAcc = 0;

  return (
    <div className="flex items-center gap-4">
      <div className="relative h-24 w-24 shrink-0">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth={strokeWidth}
          />
          {visibleItems.map((item, i) => {
            const frac = Math.max(0, item.value) / total;
            const dash = Math.max(0, frac * circumference);
            const offset = -offsetAcc;
            offsetAcc += dash;
            const dimmed =
              Boolean(focusNorm) && item.label.trim().toLowerCase() !== focusNorm;
            return (
              <circle
                key={`${item.label}-${i}`}
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke={item.color}
                opacity={dimmed ? 0.35 : 1}
                strokeWidth={strokeWidth}
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={offset}
              />
            );
          })}
        </svg>
        {totalValue && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
            <span className="text-sm font-bold text-slate-900 tabular-nums">
              {totalValue}
            </span>
            {totalLabel && (
              <span className="mt-0.5 text-[8.5px] font-medium text-slate-500 uppercase tracking-wide">
                {totalLabel}
              </span>
            )}
          </div>
        )}
      </div>

      <ul className="min-w-0 flex-1 space-y-1.5">
        {visibleItems.map((item, i) => {
          const dimmed =
            Boolean(focusNorm) && item.label.trim().toLowerCase() !== focusNorm;
          return (
            <li
              key={`${item.label}-leg-${i}`}
              className={`flex items-center justify-between gap-2 text-[10px] ${
                dimmed ? 'opacity-45' : ''
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-[2px] shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span className="truncate font-medium text-slate-800">
                  {item.label}
                </span>
              </span>
              <span className="text-[9.5px] text-slate-500 tabular-nums shrink-0">
                {item.displayValue}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function GenericBarChart({
  items,
  emptyText,
  focusLabel,
}: GenericChartProps) {
  if (items.length === 0) {
    return <p className="text-[10.5px] italic text-slate-400">{emptyText}</p>;
  }

  const focusNorm = (focusLabel || '').trim().toLowerCase();
  const maxVal = Math.max(1, ...items.map((i) => i.value));

  return (
    <div className="space-y-1.5">
      {items.slice(0, 4).map((item, idx) => {
        const widthPct = Math.max(8, Math.round((item.value / maxVal) * 100));
        const dimmed =
          Boolean(focusNorm) && item.label.trim().toLowerCase() !== focusNorm;
        return (
          <div
            key={`${item.label}-${idx}`}
            className={`grid grid-cols-[100px_1fr_62px] items-center gap-2 text-[10.5px] ${
              dimmed ? 'opacity-40' : ''
            }`}
          >
            <span className="truncate font-medium text-slate-800">
              {item.label}
            </span>
            <svg viewBox="0 0 100 10" preserveAspectRatio="none" className="h-2.5 w-full">
              <rect x={0} y={0} width={100} height={10} rx={2} fill="#eef2f6" />
              <rect x={0} y={0} width={widthPct} height={10} rx={2} fill={item.color} />
            </svg>
            <span className="text-[9.5px] text-slate-600 tabular-nums text-right">
              {item.displayValue}
            </span>
          </div>
        );
      })}
    </div>
  );
}
