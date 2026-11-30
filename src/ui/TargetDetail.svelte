<script lang="ts">
  import type { Target, TargetVerdict } from '../lib/types'
  import type { PlanInput } from '../lib/plan/night'
  import { explainTarget } from '../lib/plan/night'
  import { commonName } from '../lib/catalog/names'
  import { nightSeries } from '../lib/plan/series'
  import { framePreview } from '../lib/gear/preview'
  import { frameFit } from '../lib/gear/fit'
  import { appState } from '../lib/store/state.svelte'
  import { weather } from '../lib/store/weather.svelte'
  import { HOUR_MS, cloudStatus } from '../lib/weather/cloud'
  import { fitText, imageScaleText, factorRows, hoursText, moonNote, peakText, windowText } from './format'
  import { baselineSqm } from '../lib/sky/brightness'
  import AltitudeChart from './AltitudeChart.svelte'
  import CloudBand from './CloudBand.svelte'
  import MoonStrip from './MoonStrip.svelte'
  import FramePreview from './FramePreview.svelte'

  let { target, input, onback, backLabel = '‹ Tonight' }: {
    target: Target | null; input: Omit<PlanInput, 'catalog'>; onback: () => void; backLabel?: string
  } = $props()

  const verdict: TargetVerdict | null = $derived(target ? explainTarget(input, target) : null)
  const common = $derived(target ? commonName(target.names) : null)
  const sky = $derived({
    baseSqm: baselineSqm(input.site.sky),
    filterKind: input.gear.filters.find((f) => f.id === input.filterId)?.kind ?? ('none' as const),
  })
  const series = $derived(target ? nightSeries(input.site, input.gear, input.settings, input.date, target, sky) : null)
  const fit = $derived(
    verdict?.kind === 'entry' ? verdict.entry.fit
      : target ? frameFit(target, input.gear, input.settings.tooSmallFill) : null,
  )
  const preview = $derived(target && fit ? framePreview(target, input.gear, fit) : null)

  const forecast = $derived(appState.cloudForecast ? weather.forecast : null)
  const showBand = $derived.by(() => {
    const f = forecast
    const n = f?.times.length ?? 0
    return !!(f && series && n > 0 && series.span.end > f.times[0] && series.span.start < f.times[n - 1] + HOUR_MS)
  })
  const cloudLine = $derived(
    series && appState.cloudForecast
      ? cloudStatus({
          forecast: weather.forecast, failed: weather.failed, online: weather.online,
          night: series.span, now: Date.now(), timezone: input.site.timezone,
        })
      : null,
  )

  function hiddenText(v: Extract<TargetVerdict, { kind: 'hidden' }>): string {
    switch (v.cause) {
      case 'no-dark': return 'Hidden: no usable darkness this night'
      case 'never-rises': return `Hidden: never rises above ${input.gear.minAltDeg}° from here`
      case 'never-clears': return "Hidden: never clears your horizon while it's dark"
      case 'short-gaps': return 'Hidden: only clear for gaps under 30 minutes'
      case 'too-small': return `Hidden: too small — fills ${Math.round((v.fill ?? 0) * 100)}% of the frame`
      case 'too-faint': return `Hidden: too faint — ${(v.contrastMag ?? 0).toFixed(1)} mag fainter than the sky`
      case 'moonlit': return "Hidden: washed out by the Moon whenever it's above your horizon"
    }
  }
</script>

<section class="detail" aria-label="Target detail">
  <button type="button" class="back" onclick={onback}>{backLabel}</button>
  {#if !target || !verdict}
    <p>This target isn't in the catalogue any more.</p>
  {:else}
    <h2>{target.names[0] ?? target.id}{#if common}{' '}<span class="common">{common}</span>{/if}</h2>
    <p class="kind">{target.type} · {target.emission}</p>
    {#if verdict.kind === 'entry'}
      <p class="summary">
        <span class="time">{windowText(verdict.entry, input.site.timezone)}</span> {hoursText(verdict.entry)} ·
        {peakText(verdict.entry)}{#if fitText(verdict.entry.fit)}{' '}· {fitText(verdict.entry.fit)}{/if}
      </p>
      <p class="score">Score {Math.round(verdict.entry.score * 100)} / 100</p>
    {:else}
      <p class="summary hidden-reason">{hiddenText(verdict)}</p>
    {/if}
    <div class="cols">
    <div class="charts">
      {#if series}
        <AltitudeChart
          {series}
          windows={verdict.kind === 'entry' ? verdict.entry.windows : []}
          best={verdict.kind === 'entry' ? verdict.entry.best : null}
          gear={input.gear}
          dark={series.dark}
          timezone={input.site.timezone}
          hasHorizon={input.site.horizon !== null}
        />
        {#if forecast && showBand}
          <CloudBand {forecast} span={series.span} best={verdict.kind === 'entry' ? verdict.entry.best : null} />
        {/if}
        {#if cloudLine}<p class="cloud-status" role="status">{cloudLine}</p>{/if}
        <MoonStrip {series} timezone={input.site.timezone} />
      {/if}
    </div>
    <div class="side">
      {#if preview && fit}
        <FramePreview {preview} fitText={fitText(fit)} scaleText={imageScaleText(input.gear)} {target} />
      {/if}
    {#if verdict.kind === 'entry'}
      <dl class="factors">
        {#each factorRows(verdict.entry, series ? moonNote(series, verdict.entry.best, input.site.timezone) : 'Moon down') as [k, v] (k)}
          <dt>{k}</dt><dd>{v}</dd>
        {/each}
      </dl>
    {/if}
    </div>
    </div>
  {/if}
</section>

<style>
  .detail { padding-top: 4px; }
  .back { min-height: 36px; padding: 0 10px; }
  h2 { font-size: 18px; margin: 12px 0 2px; overflow-wrap: anywhere; }
  .common { color: var(--text-dim); font-weight: normal; }
  .kind { color: var(--text-dim); margin: 0 0 8px; }
  .cloud-status { margin: 0 0 12px; font-size: 12px; color: var(--text-dim); }
  .summary { margin: 4px 0 4px; }
  .score { margin: 0 0 12px; color: var(--text-dim); }
  .factors { display: grid; grid-template-columns: auto 1fr; gap: 2px 12px; margin: 12px 0 0; font-size: 14px; color: var(--text-dim); }
  .factors dt, .factors dd { margin: 0; }
  /* Charts keep their phone size (their text scales with width); the side column takes the rest. */
  @media (min-width: 1000px) {
    .cols { display: grid; grid-template-columns: minmax(0, 560px) minmax(0, 1fr); gap: 32px; align-items: start; }
    .side { max-width: 400px; }
    .side .factors { margin-top: 16px; }
  }
</style>
