<script lang="ts">
  import { untrack } from 'svelte'
  import { MAX_REDUCERS, validateCamera, validateTelescope, type OwnCamera, type OwnTelescope } from '../lib/gear/partForm'
  import type { CameraSpec, TelescopeSpec } from '../lib/types'

  type Props =
    | { kind: 'camera'; part?: CameraSpec; onsave: (v: OwnCamera) => void; oncancel: () => void }
    | { kind: 'telescope'; part?: TelescopeSpec; onsave: (v: OwnTelescope) => void; oncancel: () => void }
  let props: Props = $props()

  const str = (n: number | undefined) => (n === undefined ? '' : String(n))
  // Initial values only; the form is remounted for each part being edited.
  const cam = untrack(() => (props.kind === 'camera' ? props.part : undefined))
  const tel = untrack(() => (props.kind === 'telescope' ? props.part : undefined))

  let maker = $state((cam ?? tel)?.maker ?? '')
  let model = $state((cam ?? tel)?.model ?? '')
  let colour = $state<string>(cam?.colour ?? 'colour')
  let pixelUm = $state(str(cam?.pixelUm))
  let pixelsW = $state(str(cam?.pixelsW))
  let pixelsH = $state(str(cam?.pixelsH))
  let sensorWmm = $state(str(cam?.sensorWmm))
  let sensorHmm = $state(str(cam?.sensorHmm))
  let apertureMm = $state(str(tel?.apertureMm))
  let focalLengthMm = $state(str(tel?.focalLengthMm))
  let reducers = $state((tel?.reducers ?? []).map((r) => ({ name: r.name, factor: String(r.factor) })))
  let error = $state('')

  // Number inputs bind to numbers (or null when empty), so turn every field back into text.
  const txt = (v: unknown) => (v === null || v === undefined ? '' : String(v))

  function submit(e: Event): void {
    e.preventDefault()
    if (props.kind === 'camera') {
      const r = validateCamera({
        maker, model, colour, pixelUm: txt(pixelUm), pixelsW: txt(pixelsW), pixelsH: txt(pixelsH),
        sensorWmm: txt(sensorWmm), sensorHmm: txt(sensorHmm),
      })
      if (r.ok) props.onsave(r.value)
      else error = r.error
    } else {
      const input: Record<string, string> = { maker, model, apertureMm: txt(apertureMm), focalLengthMm: txt(focalLengthMm) }
      reducers.forEach((r, i) => { input[`reducerName${i}`] = r.name; input[`reducerFactor${i}`] = txt(r.factor) })
      const r = validateTelescope(input)
      if (r.ok) props.onsave(r.value)
      else error = r.error
    }
  }
</script>

<section class="card" aria-label={props.kind === 'camera' ? 'Camera details' : 'Telescope details'}>
  <form onsubmit={submit} novalidate>
    <label>Maker<input type="text" bind:value={maker} /></label>
    <label>Model<input type="text" bind:value={model} /></label>
    {#if props.kind === 'camera'}
      <label>Sensor
        <select bind:value={colour}>
          <option value="colour">Colour</option>
          <option value="mono">Mono</option>
        </select>
      </label>
      <label>Pixel size (µm)<input type="number" step="any" min="1" max="20" bind:value={pixelUm} /></label>
      <p class="hint">Give either the resolution or the sensor size.</p>
      <div class="pair">
        <label>Pixels wide<input type="number" step="1" bind:value={pixelsW} /></label>
        <label>Pixels high<input type="number" step="1" bind:value={pixelsH} /></label>
      </div>
      <div class="pair">
        <label>Sensor width (mm)<input type="number" step="any" bind:value={sensorWmm} /></label>
        <label>Sensor height (mm)<input type="number" step="any" bind:value={sensorHmm} /></label>
      </div>
    {:else}
      <label>Aperture (mm)<input type="number" step="any" bind:value={apertureMm} /></label>
      <label>Focal length (mm)<input type="number" step="any" bind:value={focalLengthMm} /></label>
      <fieldset>
        <legend>Reducers</legend>
        {#each reducers as r, i (i)}
          <div class="pair">
            <label>Reducer name<input type="text" bind:value={r.name} /></label>
            <label>Factor (0.3–1.5)<input type="number" step="any" bind:value={r.factor} /></label>
          </div>
          <button type="button" onclick={() => reducers.splice(i, 1)}>Remove reducer {i + 1}</button>
        {/each}
        {#if reducers.length < MAX_REDUCERS}
          <button type="button" onclick={() => reducers.push({ name: '', factor: '' })}>+ Add reducer</button>
        {/if}
      </fieldset>
    {/if}
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <div class="actions">
      <button type="submit">Save</button>
      <button type="button" onclick={props.oncancel}>Cancel</button>
    </div>
  </form>
</section>

<style>
  .card { background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 12px; margin: 8px 0; }
  form { display: grid; gap: 8px; }
  label { display: grid; gap: 2px; font-size: 13px; color: var(--text-dim); }
  input, select { width: 100%; min-height: 40px; box-sizing: border-box; }
  .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  fieldset { border: 1px solid var(--border); border-radius: 6px; margin: 0; padding: 4px 10px 8px; display: grid; gap: 8px; }
  legend { color: var(--text-dim); font-size: 13px; padding: 0 4px; }
  .hint { margin: 0; font-size: 13px; color: var(--text-dim); }
  .error { margin: 0; color: var(--bad, #e66); font-size: 13px; }
  .actions { display: flex; gap: 8px; }
  button { min-height: 40px; }
</style>
