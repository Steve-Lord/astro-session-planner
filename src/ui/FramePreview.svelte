<script lang="ts">
  import { onDestroy, untrack } from 'svelte'
  import type { Target } from '../lib/types'
  import { previewGeometry, type FramePreview } from '../lib/gear/preview'
  import { loadSkyImage, releaseSkyImage, skyImageRequest } from '../lib/sky/skyImage'

  let { preview, fitText, scaleText, target }: {
    preview: FramePreview; fitText: string; scaleText: string; target: Pick<Target, 'ra' | 'dec' | 'id'>
  } = $props()

  const geom = $derived(previewGeometry(preview))
  const request = $derived(skyImageRequest(target, geom))
  const requestUrl = $derived(request?.url ?? null)

  let sky = $state<'plain' | 'loading' | 'shown'>('plain')
  let message = $state<string | null>(null)
  let blobUrl = $state<string | null>(null)
  let destroyed = false
  /** Bumped on every reset, so a load started before it can never land. */
  let generation = 0

  function reset(): void {
    generation++
    releaseSkyImage(blobUrl)
    blobUrl = null
    sky = 'plain'
    message = null
  }

  // Every target or gear change (a new request URL) returns to plain and drops the image.
  $effect.pre(() => {
    void requestUrl
    untrack(reset)
  })

  onDestroy(() => {
    destroyed = true
    releaseSkyImage(blobUrl)
    blobUrl = null
  })

  async function show(): Promise<void> {
    const url = requestUrl
    const gen = generation
    if (url === null || sky === 'loading') return
    sky = 'loading'
    message = null
    const result = await loadSkyImage(url, { timeoutMs: (window as unknown as { __SKY_TIMEOUT_MS?: number }).__SKY_TIMEOUT_MS })
    if (destroyed || gen !== generation || url !== requestUrl) {
      // A late answer for a target or gear no longer shown.
      if (result.ok) releaseSkyImage(result.blobUrl)
      return
    }
    if (result.ok) {
      blobUrl = result.blobUrl
      sky = 'shown'
    } else {
      sky = 'plain'
      message = result.reason === 'offline' ? 'Sky image not available offline' : "Sky image couldn't be loaded"
    }
  }

  function toggle(): void {
    if (sky === 'shown') reset()
    else void show()
  }

  const field = $derived(`field ${Math.round(preview.frameW)}′×${Math.round(preview.frameH)}′`)
  const caption = $derived(
    sky === 'shown'
      ? `${fitText} · ${field} · DSS2 colour survey, north up · ${scaleText}`
      : `${preview.ellipse === null ? 'size unknown' : fitText} · ${field}` +
          (preview.posAngle === null ? ' · orientation unknown' : ` · PA ${preview.posAngle}°, not drawn`) +
          ` · ${scaleText}`,
  )
</script>

<figure class="frame-preview">
  <svg viewBox="0 0 {geom.vbW} {geom.h.toFixed(1)}" role="img" aria-label="Frame preview">
    {#if sky === 'shown' && blobUrl}
      <image href={blobUrl} x="0" y="0" width={geom.vbW} height={geom.h} preserveAspectRatio="none" />
    {/if}
    {#each geom.panels as p, i (i)}
      <rect class="panel" class:over-sky={sky === 'shown'} x={p.x} y={p.y} width={geom.fw} height={geom.fh} />
    {/each}
    {#if geom.panels.length > 1}
      {#each geom.panels as p, i (i)}
        <text class="panel-no" class:over-sky={sky === 'shown'} x={p.x + 6} y={p.y + 16}>{i + 1}</text>
      {/each}
    {/if}
    {#if preview.ellipse && sky !== 'shown'}
      <ellipse class="object" cx={geom.cx} cy={geom.cy} rx={preview.ellipse.rx * geom.s} ry={preview.ellipse.ry * geom.s} />
    {/if}
  </svg>
  <p class="caption">{caption}</p>
  <div class="sky">
    {#if request}
      <button type="button" disabled={sky === 'loading'} onclick={toggle}>
        {sky === 'loading' ? 'Loading…' : sky === 'shown' ? 'Hide sky' : 'Show sky'}
      </button>
      {#if message}<span class="sky-msg" role="status">{message}</span>{/if}
    {:else}
      <span class="sky-msg">Field too large for a sky image</span>
    {/if}
  </div>
</figure>

<style>
  figure { margin: 0 0 12px; }
  svg { display: block; width: 100%; max-width: 560px; height: auto; }
  .panel { fill: rgba(255, 255, 255, 0.09); stroke: #9aa0ae; stroke-width: 1.2; }
  .panel.over-sky { fill: none; stroke: var(--accent-text); stroke-width: 1.6; }
  .panel-no.over-sky { fill: #fff; paint-order: stroke; stroke: rgba(0, 0, 0, 0.7); stroke-width: 3px; }
  .panel-no { fill: #c9cdd6; font-size: 13px; font-weight: 600; }
  .object { fill: rgba(181, 71, 58, 0.18); stroke: var(--accent-text); stroke-width: 1.6; }
  .caption { margin: 4px 0 0; font-size: 13px; color: var(--text-dim); }
  .sky { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin-top: 6px; }
  .sky button { min-height: 36px; padding: 0 12px; }
  .sky-msg { font-size: 13px; color: var(--text-dim); overflow-wrap: anywhere; }
</style>
