<script lang="ts">
  import { previewGeometry, type FramePreview } from '../lib/gear/preview'

  let { preview, fitText }: { preview: FramePreview; fitText: string } = $props()

  const geom = $derived(previewGeometry(preview))

  const caption = $derived(
    `${preview.ellipse === null ? 'size unknown' : fitText} · field ${Math.round(preview.frameW)}′×${Math.round(preview.frameH)}′` +
      (preview.posAngle === null ? ' · orientation unknown' : ` · PA ${preview.posAngle}°, not drawn`),
  )
</script>

<figure class="frame-preview">
  <svg viewBox="0 0 {geom.vbW} {geom.h.toFixed(1)}" role="img" aria-label="Frame preview">
    {#each geom.panels as p, i (i)}
      <rect class="panel" x={p.x} y={p.y} width={geom.fw} height={geom.fh} />
    {/each}
    {#if geom.panels.length > 1}
      {#each geom.panels as p, i (i)}
        <text class="panel-no" x={p.x + 6} y={p.y + 16}>{i + 1}</text>
      {/each}
    {/if}
    {#if preview.ellipse}
      <ellipse class="object" cx={geom.cx} cy={geom.cy} rx={preview.ellipse.rx * geom.s} ry={preview.ellipse.ry * geom.s} />
    {/if}
  </svg>
  <p class="caption">{caption}</p>
</figure>

<style>
  figure { margin: 0 0 12px; }
  svg { display: block; width: 100%; max-width: 560px; height: auto; }
  .panel { fill: rgba(255, 255, 255, 0.09); stroke: #9aa0ae; stroke-width: 1.2; }
  .panel-no { fill: #c9cdd6; font-size: 13px; font-weight: 600; }
  .object { fill: rgba(181, 71, 58, 0.18); stroke: var(--accent-text); stroke-width: 1.6; }
  .caption { margin: 4px 0 0; font-size: 13px; color: var(--text-dim); }
</style>
