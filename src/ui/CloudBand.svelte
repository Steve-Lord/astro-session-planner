<script lang="ts">
  import type { TimeWindow } from '../lib/types'
  import { HOUR_MS, windowCloud, type CloudForecast } from '../lib/weather/cloud'
  import { VB_W, spanBand } from './chartAxis'

  let { forecast, span, best }: { forecast: CloudForecast; span: TimeWindow; best: TimeWindow | null } = $props()

  const hours = $derived(
    forecast.times.flatMap((t, i) => {
      const c = forecast.cover[i]
      const b = c === null ? null : spanBand({ start: t, end: t + HOUR_MS }, span)
      return b && c !== null ? [{ t, c, ...b }] : []
    }),
  )
  const pct = $derived(best ? windowCloud(forecast, best) : null)
  const caption = $derived(pct === null ? 'Cloud: no forecast for this window' : `Cloud over the window: ${Math.round(pct)}%`)
</script>

<figure class="cloud">
  <svg viewBox="0 0 {VB_W} 14" role="img" aria-label="Cloud">
    <title>Hourly cloud cover, darker is cloudier</title>
    {#each hours as h (h.t)}
      <rect x={h.x} y="0" width={h.w} height="14" fill-opacity={h.c / 100} />
    {/each}
  </svg>
  <figcaption>{caption}</figcaption>
</figure>

<style>
  figure { margin: 0 0 12px; }
  svg { display: block; width: 100%; max-width: 560px; height: auto; }
  rect { fill: #aab0bd; }
  figcaption { font-size: 12px; color: var(--text-dim); margin-top: 2px; }
</style>
