<script lang="ts">
  import { appState } from '../lib/store/state.svelte'
  import { ensureFilter, findGear } from '../lib/store/gear.svelte'
  import { allParts } from '../lib/gear/parts'
  import { SEESTAR_RIG, availableFilters, factorLabel, imageScaleArcsec, partName, samplingHint, sensorMm } from '../lib/gear/rig'
  import { fovArcmin } from '../lib/gear/fit'
  import type { Gear, Rig } from '../lib/types'
  import PartPicker from './PartPicker.svelte'

  let { rigId }: { rigId: string } = $props()

  const MOUNTS: { id: Gear['mount']; label: string }[] = [
    { id: 'altaz', label: 'Alt-az' },
    { id: 'eq', label: 'Equatorial' },
  ]
  const MIN_ALT = { min: 0, max: 60 }
  const FACTOR = { min: 0.3, max: 1.5 }

  const rig = $derived(appState.rigs.find((r) => r.id === rigId))
  const parts = $derived(allParts(appState))
  const gear = $derived(rig ? findGear(rig.id) : undefined)
  const menu = $derived(rig ? availableFilters(rig, parts) : [])
  const smart = $derived(rig && rig.parts.kind === 'smart' ? parts.smartScopes.find((s) => s.id === (rig.parts as { smartId: string }).smartId) : undefined)
  const telescope = $derived(rig && rig.parts.kind === 'camera' ? parts.telescopes.find((t) => t.id === (rig.parts as { telescopeId: string }).telescopeId) : undefined)
  const factor = $derived(rig && rig.parts.kind === 'camera' ? rig.parts.factor : 1)

  const deg = (arcmin: number) => (arcmin / 60).toFixed(2)
  const summary = $derived.by(() => {
    if (!gear) return ''
    const fov = fovArcmin(gear)
    const scale = imageScaleArcsec(gear)
    return `${Math.round(fov.long)}′ × ${Math.round(fov.short)}′ (${deg(fov.long)}° × ${deg(fov.short)}°) · ${scale.toFixed(2)}″/px (${samplingHint(scale)}) · ${gear.minAltDeg}°–${gear.maxAltDeg}°`
  })

  const camera = $derived(rig && rig.parts.kind === 'camera' ? parts.cameras.find((c) => c.id === (rig.parts as { cameraId: string }).cameraId) : undefined)
  // Read-only specs for each built-in part in the rig.
  const specParts = $derived.by(() => {
    const out: { title: string; rows: [string, string][]; source: string; checked: string }[] = []
    if (smart?.builtIn) {
      out.push({ title: partName(smart), source: smart.source, checked: smart.checked, rows: [
        ['Focal length', `${smart.focalLengthMm} mm`], ['Sensor', `${smart.sensorWmm} × ${smart.sensorHmm} mm`],
        ['Pixel size', `${smart.pixelUm} µm`], ['Colour', smart.colour] ] })
    }
    if (camera?.builtIn) {
      const size = sensorMm(camera)
      const rows: [string, string][] = [['Pixel size', `${camera.pixelUm} µm`], ['Colour', camera.colour]]
      if (camera.pixelsW != null && camera.pixelsH != null) rows.push(['Resolution', `${camera.pixelsW} × ${camera.pixelsH}`])
      if (size) rows.push(['Sensor', `${Number(size.w.toFixed(2))} × ${Number(size.h.toFixed(2))} mm`])
      out.push({ title: partName(camera), source: camera.source, checked: camera.checked, rows })
    }
    if (telescope?.builtIn) {
      const rows: [string, string][] = [['Aperture', `${telescope.apertureMm} mm`], ['Focal length', `${telescope.focalLengthMm} mm`]]
      for (const r of telescope.reducers) rows.push([r.name, `${r.factor}×`])
      out.push({ title: partName(telescope), source: telescope.source, checked: telescope.checked, rows })
    }
    return out
  })

  /** After any change that might drop the selected rig's filter. */
  function settle(): void { ensureFilter() }

  function setMount(m: Gear['mount']): void {
    if (rig && rig.mount !== m) rig.mount = m
  }

  function toggleFilter(id: string, on: boolean): void {
    if (!rig) return
    const next = menu.filter((f) => (f.id === id ? on : rig.filterIds.includes(f.id))).map((f) => f.id)
    if (next.length === 0) return
    rig.filterIds = next
    settle()
  }

  /** The ticked filters still on a new menu; the first menu filter if none remain. */
  function carryFilters(r: Rig, cameraId: string): string[] {
    const newMenu = availableFilters({ ...r, parts: { kind: 'camera', cameraId, telescopeId: '', factor: 1 } }, parts)
    const kept = newMenu.filter((f) => r.filterIds.includes(f.id)).map((f) => f.id)
    return kept.length > 0 || newMenu.length === 0 ? kept : [newMenu[0].id]
  }

  function pickCamera(cameraId: string): void {
    if (!rig || rig.parts.kind !== 'camera') return
    const filterIds = carryFilters(rig, cameraId)
    rig.parts.cameraId = cameraId
    if (filterIds.length > 0) rig.filterIds = filterIds
    settle()
  }

  function pickTelescope(telescopeId: string): void {
    if (!rig || rig.parts.kind !== 'camera') return
    rig.parts.telescopeId = telescopeId
    rig.parts.factor = 1
    customMode = false
  }

  // Reducer select: 'none', a named reducer (r0, r1...), or 'custom'.
  let customMode = $state(false)
  let customText = $state('')
  const isCustom = $derived(customMode || (telescope !== undefined && factorLabel(factor, telescope).startsWith('custom')))
  const reducerValue = $derived.by(() => {
    if (isCustom) return 'custom'
    if (!telescope || factor === 1) return 'none'
    return 'r' + telescope.reducers.findIndex((r) => r.factor.toFixed(3) === factor.toFixed(3))
  })
  const customOptionLabel = $derived(telescope && isCustom && factor !== 1 ? factorLabel(factor, telescope) : 'Custom…')

  function pickReducer(v: string): void {
    if (!rig || rig.parts.kind !== 'camera' || !telescope) return
    if (v === 'custom') {
      customMode = true
      customText = String(rig.parts.factor)
      return
    }
    customMode = false
    rig.parts.factor = v === 'none' ? 1 : telescope.reducers[Number(v.slice(1))].factor
  }

  function typeFactor(text: string): void {
    customText = text
    const n = Number(text)
    if (rig && rig.parts.kind === 'camera' && text.trim() !== '' && Number.isFinite(n) && n >= FACTOR.min && n <= FACTOR.max) {
      rig.parts.factor = n
    }
  }

  function typeMinAlt(text: string): void {
    const n = Number(text)
    if (rig && text.trim() !== '' && Number.isFinite(n) && n >= MIN_ALT.min && n <= MIN_ALT.max) rig.minAltDeg = n
  }

  function rename(text: string): void {
    if (rig && text.trim() !== '') rig.name = text.trim()
  }

  function remove(): void {
    if (!rig || rig.id === SEESTAR_RIG.id) return
    const i = appState.rigs.findIndex((r) => r.id === rig.id)
    if (i >= 0) appState.rigs.splice(i, 1)
    ensureFilter()
  }
</script>

{#if rig}
  <section class="card" aria-label={rig.name}>
    <h3>{rig.name}</h3>
    {#if !gear}
      <p class="note">Unavailable: part no longer available.</p>
      <button type="button" class="danger" onclick={remove}>Delete</button>
    {:else}
      {#if rig.parts.kind === 'smart'}
        <p class="part">{smart ? partName(smart) : ''}</p>
      {:else}
        <div class="pickers">
          <PartPicker label="Camera" parts={parts.cameras} value={rig.parts.cameraId} onpick={pickCamera} />
          <PartPicker label="Telescope" parts={parts.telescopes} value={rig.parts.telescopeId} onpick={pickTelescope} />
          <label>Reducer
            <select aria-label="Reducer" value={reducerValue} onchange={(e) => pickReducer(e.currentTarget.value)}>
              <option value="none" selected={reducerValue === 'none'}>none</option>
              {#each telescope?.reducers ?? [] as r, i (r.name)}
                <option value={'r' + i} selected={reducerValue === 'r' + i}>{r.name}</option>
              {/each}
              <option value="custom" selected={reducerValue === 'custom'}>{customOptionLabel}</option>
            </select>
          </label>
          {#if isCustom}
            <label>Custom factor ({FACTOR.min}–{FACTOR.max})
              <input type="number" min={FACTOR.min} max={FACTOR.max} step="0.01" value={customText || factor}
                oninput={(e) => typeFactor(e.currentTarget.value)}
                onblur={() => (customText = String(factor))} />
            </label>
          {/if}
        </div>
      {/if}

      <fieldset>
        <legend>Filters</legend>
        {#each menu as f (f.id)}
          {@const on = rig.filterIds.includes(f.id)}
          {@const last = on && rig.filterIds.filter((id) => menu.some((m) => m.id === id)).length === 1}
          <label class="check"><input type="checkbox" checked={on} disabled={last} onchange={(e) => toggleFilter(f.id, e.currentTarget.checked)} />{f.name}</label>
        {/each}
      </fieldset>

      <div class="row">
        <span class="lbl">Mount</span>
        <div class="seg" role="group" aria-label="Mount">
          {#each MOUNTS as m (m.id)}
            <button type="button" aria-pressed={rig.mount === m.id} onclick={() => setMount(m.id)}>{m.label}</button>
          {/each}
        </div>
      </div>
      <label class="row">Minimum altitude (°)
        <input type="number" min={MIN_ALT.min} max={MIN_ALT.max} value={rig.minAltDeg}
          oninput={(e) => typeMinAlt(e.currentTarget.value)}
          onblur={(e) => (e.currentTarget.value = String(rig.minAltDeg))} />
      </label>

      <p class="summary">{summary}</p>
      {#if rig.mount === 'altaz'}
        <p class="note">Alt-az: tracking fails above 80° and the field rotates during long sessions.</p>
      {/if}

      {#if specParts.length > 0}
        <details class="specs">
          <summary>Specs</summary>
          {#each specParts as sp (sp.title)}
            <h4>{sp.title}</h4>
            <dl>
              {#each sp.rows as [k, v] (k)}<dt>{k}</dt><dd>{v}</dd>{/each}
            </dl>
            <p class="note"><a href={sp.source} target="_blank" rel="noopener noreferrer">Source</a> · checked {sp.checked}</p>
          {/each}
        </details>
      {/if}

      {#if !rig.builtIn}
        <label class="name">Name
          <input type="text" value={rig.name} onchange={(e) => { rename(e.currentTarget.value); e.currentTarget.value = rig.name }} />
        </label>
      {/if}
      {#if rig.id !== SEESTAR_RIG.id}
        <button type="button" class="danger" onclick={remove}>Delete</button>
      {/if}
    {/if}
  </section>
{/if}

<style>
  .card { background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 12px; margin: 8px 0; display: grid; gap: 8px; }
  h3 { margin: 0; font-size: 16px; }
  .part, .summary { margin: 0; }
  .pickers { display: grid; gap: 8px; }
  label { display: grid; gap: 2px; font-size: 13px; color: var(--text-dim); }
  select, input[type='number'], input[type='text'] { width: 100%; min-height: 40px; box-sizing: border-box; }
  fieldset { border: 1px solid var(--border); border-radius: 6px; margin: 0; padding: 4px 10px 8px; display: grid; gap: 2px; }
  legend { color: var(--text-dim); font-size: 13px; padding: 0 4px; }
  label.check { display: flex; align-items: center; gap: 8px; color: var(--text); font-size: 14px; min-height: 36px; }
  .row { display: grid; gap: 4px; }
  .lbl { color: var(--text-dim); font-size: 13px; }
  .seg { display: inline-flex; width: fit-content; border: 1px solid var(--border); border-radius: 6px; overflow: hidden; }
  .seg button { background: transparent; color: var(--text-dim); border: 0; padding: 4px 14px; min-height: 40px; font: inherit; cursor: pointer; }
  .seg button + button { border-left: 1px solid var(--border); }
  .seg button[aria-pressed='true'] { background: var(--surface-2); color: var(--accent-text); }
  .note { color: var(--text-dim); font-size: 13px; margin: 0; }
  .danger { justify-self: start; min-height: 40px; }
  summary { min-height: 40px; display: flex; align-items: center; cursor: pointer; color: var(--text-dim); font-size: 13px; }
  .specs h4 { margin: 6px 0 2px; font-size: 14px; }
  dl { margin: 0; display: grid; grid-template-columns: auto 1fr; gap: 2px 12px; font-size: 13px; }
  dt { color: var(--text-dim); }
  dd { margin: 0; }
  .specs a { color: var(--accent-text); }
</style>
