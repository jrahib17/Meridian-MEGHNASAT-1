import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Flame,
  Fuel,
  Radar,
  RotateCcw,
  ShieldAlert,
  Waves,
} from 'lucide-react';
import {
  ACTION_PC_THRESHOLD,
  AVOIDANCE_LIMITATION_TEXT,
  AVOIDANCE_MAX_DV_CM_S,
  AVOIDANCE_MIN_DV_CM_S,
  AVOIDANCE_STEP_DV_CM_S,
  BurnDirection,
  CONJUNCTION_HOUR,
  DEFAULT_CDM_PC_RAW,
  DEFAULT_DEADLINE_HOUR,
  DEFAULT_FLOOD_HOUR,
  DEFAULT_FUEL_PCT,
  DEFAULT_MISS_DISTANCE_M,
  DEFAULT_RADAR_HOUR,
  DEFAULT_UNCERTAINTY_M,
  DecisionResult,
  ONE_BURN_LIFE_MONTHS,
  clampHour,
  computeAvoidanceBurn,
  estimateCollisionProbability,
  findSmallestSafeBurn,
  formatHitsPerTenThousand,
} from '../lib/orbital';

interface DecisionSectionProps {
  missDistanceM: number;
  sigmaM: number;
  pcRaw: string;
  radarHour: number;
  deadlineHour: number;
  currentHour: number;
  fuelPct: number;
  floodMapping: boolean;
  floodHour: number;
  updatedPcConfirmed: boolean;
  decision: DecisionResult;
  burnDeltaVCmS: number;
  burnDirection: BurnDirection;
  burnHour: number;
  burnApplied: boolean;
  onBurnDeltaVChange: (value: number) => void;
  onBurnDirectionChange: (dir: BurnDirection) => void;
  onBurnHourChange: (hour: number) => void;
  onMissChange: (value: number) => void;
  onSigmaChange: (value: number) => void;
  onPcRawChange: (value: string) => void;
  onRadarHourChange: (value: number) => void;
  onDeadlineHourChange: (value: number) => void;
  onCurrentHourChange: (value: number) => void;
  onFuelPctChange: (value: number) => void;
  onFloodMappingChange: (value: boolean) => void;
  onFloodHourChange: (value: number) => void;
  onConfirmUpdatedPc: () => void;
  onResetDefaults: () => void;
  onOpenDebrisSim: () => void;
  onOpenTracking: () => void;
}

const CHECK_TONE_CLASS = {
  ok: 'border-[#49e3a8]/45 bg-[#49e3a8]/10 text-[#b4ffdf]',
  warn: 'border-[#ffd275]/50 bg-[#ffd275]/10 text-[#ffe6ad]',
  alert: 'border-[#ff073a]/55 bg-[#ff073a]/12 text-[#ffb3c2]',
  neutral: 'border-[#7a00b8]/45 bg-white/[0.03] text-[#d9cceb]',
} as const;

const VERDICT_BADGE_CLASS = {
  stay: 'border-[#49e3a8]/55 bg-[#49e3a8]/12 text-[#7ef7c9]',
  wait: 'border-[#ffd275]/60 bg-[#ffd275]/12 text-[#ffe09a]',
  move: 'border-[#ff0055]/60 bg-[#ff0055]/14 text-[#ff9bc0]',
  escalate: 'border-[#ff073a]/70 bg-[#ff073a]/18 text-[#ff9db1]',
  invalid: 'border-[#ff5c93]/60 bg-[#ff5c93]/14 text-[#ffc2d8]',
} as const;

export function DecisionSection({
  missDistanceM,
  sigmaM,
  pcRaw,
  radarHour,
  deadlineHour,
  currentHour,
  fuelPct,
  floodMapping,
  floodHour,
  updatedPcConfirmed,
  decision,
  burnDeltaVCmS,
  burnDirection,
  burnHour,
  burnApplied,
  onBurnDeltaVChange,
  onBurnDirectionChange,
  onBurnHourChange,
  onMissChange,
  onSigmaChange,
  onPcRawChange,
  onRadarHourChange,
  onDeadlineHourChange,
  onCurrentHourChange,
  onFuelPctChange,
  onFloodMappingChange,
  onFloodHourChange,
  onConfirmUpdatedPc,
  onResetDefaults,
  onOpenDebrisSim,
  onOpenTracking,
}: DecisionSectionProps) {
  const sliderEstimate = estimateCollisionProbability(missDistanceM, sigmaM);
  const hoursRemaining = Math.max(0, CONJUNCTION_HOUR - clampHour(currentHour));
  const afterRadar = currentHour >= radarHour;
  const trimmedPc = pcRaw.trim();
  const parsedPc = trimmedPc === '' ? NaN : Number(trimmedPc);
  const pcIsValid = Number.isFinite(parsedPc) && parsedPc >= 0 && parsedPc <= 1;
  const pastDeadline = currentHour > deadlineHour;
  const fuelExhausted = fuelPct <= 0;
  const alreadySafe = pcIsValid && parsedPc < ACTION_PC_THRESHOLD;
  const plannerDisabled = !pcIsValid || pastDeadline || fuelExhausted;
  const plannerDisabledReason = !pcIsValid
    ? 'Disabled: enter a valid official CDM Pc between 0 and 1.'
    : pastDeadline
      ? `Disabled: current hour (${currentHour.toFixed(1)}) is past the upload deadline (hour ${deadlineHour}).`
      : fuelExhausted
        ? 'Disabled: no fuel remaining (0%).'
        : null;

  const minBurnHour = clampHour(currentHour);
  const maxBurnHour = clampHour(Math.max(minBurnHour, deadlineHour));
  const effectiveBurnHour = Math.max(minBurnHour, Math.min(maxBurnHour, burnHour));

  const burnPlan = pcIsValid
    ? computeAvoidanceBurn({
        deltaVCmS: burnDeltaVCmS,
        direction: burnDirection,
        burnHour: effectiveBurnHour,
        missDistanceM,
        sigmaM,
        cdmPc: parsedPc,
      })
    : null;

  const handleFindSmallestSafe = () => {
    if (plannerDisabled || alreadySafe) return;
    const found = findSmallestSafeBurn({
      missDistanceM,
      sigmaM,
      cdmPc: parsedPc,
      burnHour: effectiveBurnHour,
      direction: burnDirection,
    });
    if (found) {
      onBurnDeltaVChange(found.deltaVCmS);
    }
  };

  const smallestSafeAvailable =
    !plannerDisabled && !alreadySafe && pcIsValid
      ? findSmallestSafeBurn({
          missDistanceM,
          sigmaM,
          cdmPc: parsedPc,
          burnHour: effectiveBurnHour,
          direction: burnDirection,
        })
      : null;

  const parseSafeHour = (raw: string, fallback: number) => {
    const n = Number(raw);
    return Number.isFinite(n) ? clampHour(n) : fallback;
  };

  return (
    <section
      data-testid="alerts-page"
      className="pointer-events-auto mx-auto w-full max-w-[1160px] pt-3 pb-24 space-y-5"
    >
      {/* Header banner */}
      <div
        data-ui-panel
        className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-[#7a00b8]/60 bg-[var(--panel-solid)] p-5 sm:p-6"
      >
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#d2a8ff]">
            CDM-2026-884 · Meghna-Sat 1 vs SL-16 DEB
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[var(--ink)]">
            Alerts &amp; Conjunction Decision
          </h1>
          <p className="mt-1.5 max-w-2xl text-xs sm:text-sm leading-relaxed text-[var(--dim)]">
            Official Conjunction Data Messages (CDMs) come from the US Space Force&apos;s 18th Space Defense Squadron. Enter the official CDM Pc below—the simplified slider estimate is shown separately and never overwrites it.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onResetDefaults}
            data-testid="alerts-reset-btn"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#7a00b8]/55 bg-[#0d0824] px-3.5 py-2 text-xs font-medium text-[#efe8fa] transition-colors hover:border-[#ff0055] hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset CDM-2026-884
          </button>
          <button
            type="button"
            onClick={onOpenDebrisSim}
            data-testid="alerts-open-debris-sim"
            className="og-gradient-btn inline-flex items-center gap-1.5 rounded-full border border-white/20 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Flame className="h-3.5 w-3.5" aria-hidden="true" />
            Open Debris Sim
          </button>
        </div>
      </div>

      {/* Post-radar prompt when radar hour has passed and updated Pc is not yet confirmed */}
      {afterRadar && !updatedPcConfirmed && (
        <div
          data-ui-panel
          data-testid="post-radar-prompt"
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#ffd275]/65 bg-[#221908]/95 px-5 py-4"
        >
          <div className="flex items-start gap-3">
            <Radar className="mt-0.5 h-5 w-5 shrink-0 text-[#ffd275]" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-[#ffe8b5]">
                Hour {radarHour} radar update has arrived
              </p>
              <p className="mt-0.5 text-xs text-[#ecd6a4]">
                Enter the updated official CDM Pc value below and confirm it before making a final Move or Stay decision.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onConfirmUpdatedPc}
            disabled={!pcIsValid}
            data-testid="confirm-updated-pc-btn"
            className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              pcIsValid
                ? 'border-[#ffd275]/80 bg-[#ffd275]/20 text-[#fff2cc] hover:bg-[#ffd275]/30 cursor-pointer'
                : 'border-white/15 bg-white/5 text-white/40 cursor-not-allowed'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Confirm updated Pc
          </button>
        </div>
      )}

      {/* Verdict & 5-check summary */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.08fr_1fr]">
        <div
          data-ui-panel
          data-testid="alerts-verdict-card"
          className="flex flex-col justify-between rounded-2xl border border-[#7a00b8]/60 bg-[var(--panel-solid)] p-5 sm:p-6"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--dim)]">
                Recommended decision
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${VERDICT_BADGE_CLASS[decision.key]}`}
              >
                {decision.key === 'stay' ? (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : decision.key === 'invalid' ? (
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span data-testid="alerts-verdict">{decision.verdict}</span>
              </span>
            </div>

            <p
              data-testid="alerts-verdict-reason"
              className="mt-4 text-base sm:text-lg font-medium leading-relaxed text-[var(--ink)]"
            >
              {decision.reason}
            </p>

            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl border border-[#7a00b8]/35 bg-[#09061a]/90 p-3">
                <p className="text-[10.5px] text-[var(--dim)]">Official CDM Pc</p>
                <p
                  data-testid="alerts-official-pc"
                  className="mt-1 font-mono-num text-sm font-bold text-[var(--ink)]"
                >
                  {pcIsValid ? parsedPc.toExponential(2) : 'Invalid'}
                </p>
              </div>
              <div className="rounded-xl border border-[#7a00b8]/35 bg-[#09061a]/90 p-3">
                <p className="text-[10.5px] text-[var(--dim)]">TCA countdown</p>
                <p className="mt-1 font-mono-num text-sm font-bold text-[var(--sun)]">
                  {hoursRemaining.toFixed(1)} h
                </p>
              </div>
              <div className="rounded-xl border border-[#7a00b8]/35 bg-[#09061a]/90 p-3">
                <p className="text-[10.5px] text-[var(--dim)]">Fuel left</p>
                <p className="mt-1 font-mono-num text-sm font-bold text-[var(--ink)]">
                  {fuelPct.toFixed(0)}%
                </p>
              </div>
              <div className="rounded-xl border border-[#7a00b8]/35 bg-[#09061a]/90 p-3">
                <p className="text-[10.5px] text-[var(--dim)]">Burn cost</p>
                <p className="mt-1 font-mono-num text-sm font-bold text-[#ff85a1]">
                  ~{ONE_BURN_LIFE_MONTHS} mo life
                </p>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#7a00b8]/30 pt-4">
            <p className="text-[11px] text-[var(--dim)]">
              Action threshold: <span className="font-mono-num text-[#efe8fa]">{ACTION_PC_THRESHOLD.toExponential(0)}</span> (1 in 10,000). A human operator makes the final call.
            </p>
            <button
              type="button"
              onClick={onOpenTracking}
              className="text-xs font-semibold text-[#d688ff] underline decoration-[#ff0055]/60 underline-offset-4 hover:text-white cursor-pointer"
            >
              View Live Tracking →
            </button>
          </div>
        </div>

        {/* Checks list: Risk, Time, Radar, Fuel, Mission */}
        <div
          data-ui-panel
          data-testid="alerts-checks"
          className="rounded-2xl border border-[#7a00b8]/60 bg-[var(--panel-solid)] p-5 sm:p-6 space-y-2.5"
        >
          <h2 className="text-sm font-semibold text-[var(--ink)]">
            Decision checks
          </h2>
          {decision.checks.map((chk) => (
            <div
              key={chk.label}
              data-testid={`check-${chk.label.toLowerCase()}`}
              className={`rounded-xl border px-3.5 py-2.5 ${CHECK_TONE_CLASS[chk.tone]}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide">{chk.label}</span>
                <span className="text-[10.5px] font-semibold opacity-90">
                  {chk.tone === 'ok'
                    ? 'OK'
                    : chk.tone === 'warn'
                      ? 'Watch'
                      : chk.tone === 'alert'
                        ? 'Action'
                        : 'Clear'}
                </span>
              </div>
              <p className="mt-1 text-xs leading-snug opacity-95">{chk.detail}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Inputs grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.25fr_0.95fr]">
        <div
          data-ui-panel
          className="rounded-2xl border border-[#7a00b8]/60 bg-[var(--panel-solid)] p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--ink)]">
              Official CDM inputs
            </h2>
            <span className="text-[11px] text-[var(--dim)]">
              Defaults: miss {DEFAULT_MISS_DISTANCE_M} m · ±{DEFAULT_UNCERTAINTY_M} m · Pc {DEFAULT_CDM_PC_RAW}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5 sm:col-span-2">
              <span className="flex items-center justify-between text-xs font-medium text-[var(--ink)]">
                <span>Official CDM Pc (0 to 1)</span>
                {!pcIsValid && (
                  <span className="text-[11px] font-semibold text-[#ff85a1]">
                    Invalid — showing &ldquo;Check the Pc&rdquo;
                  </span>
                )}
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={pcRaw}
                onChange={(e) => onPcRawChange(e.target.value)}
                data-testid="alerts-pc-input"
                placeholder="e.g. 0.00085"
                className={`w-full rounded-xl border bg-[#070518] px-3.5 py-2.5 font-mono-num text-sm text-[var(--ink)] focus:outline-none ${
                  pcIsValid
                    ? 'border-[#7a00b8]/55 focus:border-[#ff0055]'
                    : 'border-[#ff073a] focus:border-[#ff073a]'
                }`}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="flex items-center justify-between text-xs font-medium text-[var(--ink)]">
                <span>Miss distance (m)</span>
                <span className="font-mono-num text-[var(--sun)]">{missDistanceM} m</span>
              </span>
              <input
                type="number"
                min={0}
                max={2000}
                step={10}
                value={missDistanceM}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  onMissChange(Number.isFinite(v) ? Math.max(0, Math.min(2000, v)) : 0);
                }}
                data-testid="alerts-miss-input"
                className="w-full rounded-xl border border-[#7a00b8]/55 bg-[#070518] px-3.5 py-2 font-mono-num text-sm text-[var(--ink)] focus:border-[#ff0055] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="flex items-center justify-between text-xs font-medium text-[var(--ink)]">
                <span>Uncertainty ±1σ (m)</span>
                <span className="font-mono-num text-[var(--sun)]">±{sigmaM} m</span>
              </span>
              <input
                type="number"
                min={20}
                max={1500}
                step={10}
                value={sigmaM}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  onSigmaChange(Number.isFinite(v) ? Math.max(20, Math.min(1500, v)) : 20);
                }}
                data-testid="alerts-sigma-input"
                className="w-full rounded-xl border border-[#7a00b8]/55 bg-[#070518] px-3.5 py-2 font-mono-num text-sm text-[var(--ink)] focus:border-[#ff0055] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--ink)]">
                <Clock className="h-3.5 w-3.5 text-[#c77dff]" aria-hidden="true" />
                Current hour (0–26)
              </span>
              <input
                type="number"
                min={0}
                max={CONJUNCTION_HOUR}
                step={0.5}
                value={Number(currentHour.toFixed(1))}
                onChange={(e) => onCurrentHourChange(parseSafeHour(e.target.value, currentHour))}
                data-testid="alerts-current-hour-input"
                className="w-full rounded-xl border border-[#7a00b8]/55 bg-[#070518] px-3.5 py-2 font-mono-num text-sm text-[var(--ink)] focus:border-[#ff0055] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--ink)]">
                <Radar className="h-3.5 w-3.5 text-[#ffd275]" aria-hidden="true" />
                Radar update hour (0–26)
              </span>
              <input
                type="number"
                min={0}
                max={CONJUNCTION_HOUR}
                step={1}
                value={radarHour}
                onChange={(e) =>
                  onRadarHourChange(parseSafeHour(e.target.value, DEFAULT_RADAR_HOUR))
                }
                data-testid="alerts-radar-hour-input"
                className="w-full rounded-xl border border-[#7a00b8]/55 bg-[#070518] px-3.5 py-2 font-mono-num text-sm text-[var(--ink)] focus:border-[#ff0055] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--ink)]">
                <AlertTriangle className="h-3.5 w-3.5 text-[#ff5c93]" aria-hidden="true" />
                Upload deadline hour (0–26)
              </span>
              <input
                type="number"
                min={0}
                max={CONJUNCTION_HOUR}
                step={1}
                value={deadlineHour}
                onChange={(e) =>
                  onDeadlineHourChange(parseSafeHour(e.target.value, DEFAULT_DEADLINE_HOUR))
                }
                data-testid="alerts-deadline-hour-input"
                className="w-full rounded-xl border border-[#7a00b8]/55 bg-[#070518] px-3.5 py-2 font-mono-num text-sm text-[var(--ink)] focus:border-[#ff0055] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--ink)]">
                <Fuel className="h-3.5 w-3.5 text-[#49e3a8]" aria-hidden="true" />
                Fuel remaining (%)
              </span>
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                value={fuelPct}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  onFuelPctChange(Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : DEFAULT_FUEL_PCT);
                }}
                data-testid="alerts-fuel-input"
                className="w-full rounded-xl border border-[#7a00b8]/55 bg-[#070518] px-3.5 py-2 font-mono-num text-sm text-[var(--ink)] focus:border-[#ff0055] focus:outline-none"
              />
            </label>

            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#7a00b8]/35 bg-[#09061a]/90 px-3.5 py-3">
              <label className="inline-flex items-center gap-2.5 text-xs font-medium text-[var(--ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={floodMapping}
                  onChange={(e) => onFloodMappingChange(e.target.checked)}
                  data-testid="alerts-flood-toggle"
                  className="h-4 w-4 accent-[#ff0055]"
                />
                <Waves className="h-4 w-4 text-[#5ca8ff]" aria-hidden="true" />
                <span>Flood-mapping pass scheduled over southern Bangladesh</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs text-[var(--dim)]">
                <span>Pass hour (0–26)</span>
                <input
                  type="number"
                  min={0}
                  max={CONJUNCTION_HOUR}
                  step={1}
                  value={floodHour}
                  onChange={(e) =>
                    onFloodHourChange(parseSafeHour(e.target.value, DEFAULT_FLOOD_HOUR))
                  }
                  data-testid="alerts-flood-hour-input"
                  className="w-16 rounded-lg border border-[#7a00b8]/55 bg-[#070518] px-2 py-1 font-mono-num text-xs text-[var(--ink)] focus:border-[#ff0055] focus:outline-none"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Separate simplified slider estimate panel */}
        <div
          data-ui-panel
          data-testid="alerts-slider-estimate"
          className="flex flex-col justify-between rounded-2xl border border-[#7a00b8]/60 bg-[var(--panel-solid)] p-5 sm:p-6"
        >
          <div>
            <h2 className="text-base font-semibold text-[var(--ink)]">
              Simplified geometry estimate
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">
              Computed separately from Miss ({missDistanceM} m) and Uncertainty (±{sigmaM} m) assuming a circular Gaussian error and 10 m combined size. This estimate <strong className="text-[var(--ink)]">never overwrites</strong> the official CDM Pc above.
            </p>

            <div className="mt-4 rounded-xl border border-[#7a00b8]/40 bg-[#09061a]/95 p-4 space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs text-[var(--dim)]">Estimated Pc</span>
                <span
                  data-testid="alerts-est-pc"
                  className="font-mono-num text-lg font-bold text-[#d2a8ff]"
                >
                  {sliderEstimate.pc.toExponential(2)}
                </span>
              </div>
              <p className="text-xs font-mono-num text-[#efe8fa]">
                {formatHitsPerTenThousand(sliderEstimate.pc)} identical passes end in a collision.
              </p>
              <p
                className={`text-[11.5px] font-semibold ${
                  sliderEstimate.aboveThreshold ? 'text-[#ff85a1]' : 'text-[#7ef7c9]'
                }`}
              >
                {sliderEstimate.aboveThreshold
                  ? 'Estimate is at or above 10⁻⁴ threshold'
                  : 'Estimate is below 10⁻⁴ threshold'}
              </p>
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-[#7a00b8]/35 bg-[#0b0720]/85 p-3.5 text-[11px] leading-relaxed text-[var(--dim)]">
            <strong className="text-[#efe8fa]">Why can these differ?</strong> Official CDMs from the 18th Space Defense Squadron use full 3D elliptical covariance matrices and object geometry, whereas the slider shows a fast 2D circular teaching model.
          </div>
        </div>
      </div>

      {/* Avoidance Planner */}
      <div
        data-ui-panel
        data-testid="avoidance-planner"
        className="rounded-2xl border border-[#7a00b8]/60 bg-[var(--panel-solid)] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-[var(--ink)]">
              Avoidance Planner
            </h2>
            <p className="mt-1 text-xs text-[var(--dim)]">
              Test an along-track burn without overwriting the official CDM Pc. Debris Sim&apos;s Move button uses these values.
            </p>
          </div>
          <button
            type="button"
            onClick={handleFindSmallestSafe}
            disabled={plannerDisabled || alreadySafe || !smallestSafeAvailable}
            data-testid="find-smallest-safe-burn-btn"
            className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              plannerDisabled || alreadySafe || !smallestSafeAvailable
                ? 'border-white/15 bg-white/5 text-white/40 cursor-not-allowed'
                : 'border-[#49e3a8]/70 bg-[#49e3a8]/15 text-[#b4ffdf] hover:bg-[#49e3a8]/25 cursor-pointer'
            }`}
          >
            Find smallest safe burn
          </button>
        </div>

        {plannerDisabledReason && (
          <div
            data-testid="avoidance-disabled-reason"
            className="rounded-xl border border-[#ff073a]/55 bg-[#ff073a]/12 px-4 py-2.5 text-xs font-medium text-[#ffb3c2]"
          >
            {plannerDisabledReason}
          </div>
        )}

        {!plannerDisabled && alreadySafe && (
          <div
            data-testid="avoidance-no-burn-needed"
            className="rounded-xl border border-[#49e3a8]/55 bg-[#49e3a8]/12 px-4 py-2.5 text-xs font-semibold text-[#b4ffdf]"
          >
            No burn needed — official CDM Pc is already below 10⁻⁴.
          </div>
        )}

        {burnApplied && (
          <div
            data-testid="avoidance-post-burn-notice"
            className="rounded-xl border border-[#ffd275]/60 bg-[#ffd275]/12 px-4 py-2.5 text-xs font-semibold text-[#ffe6ad]"
          >
            Request a new CDM to check for new debris
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.2fr_1fr]">
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-3">
            <label className="block space-y-1.5">
              <span className="flex items-center justify-between text-xs font-medium leading-4 text-[var(--ink)]">
                <span>Delta-v (cm/s)</span>
                <span className="font-mono-num text-[var(--sun)]">{burnDeltaVCmS.toFixed(2)}</span>
              </span>
              <input
                type="number"
                min={AVOIDANCE_MIN_DV_CM_S}
                max={AVOIDANCE_MAX_DV_CM_S}
                step={AVOIDANCE_STEP_DV_CM_S}
                value={burnDeltaVCmS}
                disabled={plannerDisabled}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  onBurnDeltaVChange(
                    Number.isFinite(v)
                      ? Math.max(AVOIDANCE_MIN_DV_CM_S, Math.min(AVOIDANCE_MAX_DV_CM_S, v))
                      : 0
                  );
                }}
                data-testid="avoidance-dv-input"
                className="h-[38px] w-full rounded-xl border border-[#7a00b8]/55 bg-[#070518] px-3 py-2 font-mono-num text-sm text-[var(--ink)] focus:border-[#ff0055] focus:outline-none disabled:opacity-45 disabled:cursor-not-allowed"
              />
              <input
                type="range"
                min={AVOIDANCE_MIN_DV_CM_S}
                max={AVOIDANCE_MAX_DV_CM_S}
                step={AVOIDANCE_STEP_DV_CM_S}
                value={burnDeltaVCmS}
                disabled={plannerDisabled}
                onChange={(e) => onBurnDeltaVChange(Number(e.target.value))}
                aria-label="Delta-v slider in cm/s"
                className="og-range disabled:opacity-45"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="flex items-center text-xs font-medium leading-4 text-[var(--ink)]">Direction</span>
              <select
                value={burnDirection}
                disabled={plannerDisabled}
                onChange={(e) => onBurnDirectionChange(e.target.value as BurnDirection)}
                data-testid="avoidance-direction-select"
                className="h-[38px] w-full rounded-xl border border-[#7a00b8]/55 bg-[#070518] px-3 py-2 text-sm text-[var(--ink)] focus:border-[#ff0055] focus:outline-none disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <option value="prograde">Prograde</option>
                <option value="retrograde">Retrograde</option>
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="flex items-center justify-between text-xs font-medium leading-4 text-[var(--ink)]">
                <span>Burn hour</span>
                <span className="font-mono-num text-[var(--dim)]">
                  {minBurnHour.toFixed(1)}–{maxBurnHour.toFixed(1)}
                </span>
              </span>
              <input
                type="number"
                min={minBurnHour}
                max={maxBurnHour}
                step={0.5}
                value={Number(effectiveBurnHour.toFixed(1))}
                disabled={plannerDisabled}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (!Number.isFinite(v)) return;
                  onBurnHourChange(Math.max(minBurnHour, Math.min(maxBurnHour, v)));
                }}
                data-testid="avoidance-burn-hour-input"
                className="h-[38px] w-full rounded-xl border border-[#7a00b8]/55 bg-[#070518] px-3 py-2 font-mono-num text-sm text-[var(--ink)] focus:border-[#ff0055] focus:outline-none disabled:opacity-45 disabled:cursor-not-allowed"
              />
            </label>
          </div>

          <div className="rounded-xl border border-[#7a00b8]/40 bg-[#09061a]/95 p-4 space-y-2.5">
            {burnPlan && !plannerDisabled ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[var(--dim)]">New miss distance</span>
                  <span
                    data-testid="avoidance-new-miss"
                    className="font-mono-num text-sm font-bold text-[var(--ink)]"
                  >
                    {Math.round(burnPlan.newMissM).toLocaleString('en-US')} m
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[var(--dim)]">New Pc</span>
                  <span
                    data-testid="avoidance-new-pc"
                    className={`font-mono-num text-sm font-bold ${
                      burnPlan.safe ? 'text-[#7ef7c9]' : 'text-[#ff85a1]'
                    }`}
                  >
                    {burnPlan.newPc.toExponential(2)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[var(--dim)]">Status</span>
                  <span
                    data-testid="avoidance-status"
                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      burnPlan.safe
                        ? 'border-[#49e3a8]/55 bg-[#49e3a8]/12 text-[#7ef7c9]'
                        : 'border-[#ff073a]/60 bg-[#ff073a]/15 text-[#ff85a1]'
                    }`}
                  >
                    {burnPlan.safe ? 'Safe' : 'Not safe'}
                  </span>
                </div>
                <p className="border-t border-white/10 pt-2 text-[11px] text-[var(--dim)]">
                  One burn costs about {ONE_BURN_LIFE_MONTHS} months of mission life.
                </p>
              </>
            ) : (
              <p className="text-xs text-[var(--dim)]">
                {plannerDisabledReason ?? 'Adjust inputs to evaluate the avoidance burn.'}
              </p>
            )}
          </div>
        </div>

        <p
          data-testid="avoidance-limitation"
          className="text-[11px] leading-relaxed text-[var(--dim)]"
        >
          {AVOIDANCE_LIMITATION_TEXT}
        </p>
      </div>
    </section>
  );
}
