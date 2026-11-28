<script lang="ts">
  import type { TimeWindow } from '../lib/types'
  import { HOUR_MS, roundCloud, windowCloud, type CloudForecast } from '../lib/weather/cloud'
  import { VB_W, spanBand } from './chartAxis'

  let { forecast, span, best }: { forecast: CloudForecast; span: TimeWindow; best: TimeWindow | null } = $props()

  const hours = $derived(
    forecast.times.flatMap((t, i) => {
      const c = forecast.cover[i]
      const b = c === null ? null : spanBand({ start: t, end: t + HOUR_MS }, span)
      return b && c !== null ? [{ t, c, ...b }] : []
    }),
  )
  // A faint track under runs of hours that have data, so a clear sky (0%) differs from no forecast.
  const track = $derived.by(() => {
    const runs: { x: number; w: number }[] = []
    let start: number | null = null
    let end = 0
    const flush = () => {
      if (start === null) return
      const b = spanBand({ start, end }, span)
      if (b) runs.push(b)
      start = null
    }
    forecast.times.forEach((t, i) => {
      if (forecast.cover[i] === null) return flush()
      if (start !== null && t !== end) flush()
      if (start === null) start = t
      end = t + HOUR_MS
    })
    flush()
    return runs
  })
  const pct = $derived(best ? windowCloud(forecast, best) : null)
  const caption = $derived(pct === null ? 'Cloud: no forecast for this window' : `Cloud over the window: ${roundCloud(pct)}%`)
</script>

<figure class="cloud">
  <svg viewBox="0 0 {VB_W} 14" role="img" aria-label="Cloud">
    <title>Hourly cloud cover, lighter is cloudier</title>
    {#each track as r (r.x)}
      <rect class="track" x={r.x} y="0" width={r.w} height="14" />
    {/each}
    {#each hours as h (h.t)}
      <rect x={h.x} y="0" width={h.w} height="14" fill-opacity={h.c / 100} />
    {/each}
  </svg>
  <figcaption>{caption}</figcaption>
</figure>

<style>
  figure { margin: 0 0 12px; }
  svg { display: block; width: 100%; max-width: 560px; height: auto; }
  rect { fill: var(--cloud); }
  rect.track { fill: var(--surface-2); }
  figcaption { font-size: 12px; color: var(--text-dim); margin-top: 2px; }
</style>
