<script lang="ts">
  import { appState } from '../lib/store/state.svelte'
  import { allParts } from '../lib/gear/parts'
  import { COLOUR_FILTERS, MONO_FILTERS, defaultRigName, partName } from '../lib/gear/rig'
  import type { Rig } from '../lib/types'
  import PartPicker from './PartPicker.svelte'

  let { oncreate, oncancel }: { oncreate: (rig: Rig) => void; oncancel: () => void } = $props()

  const parts = $derived(allParts(appState))
  let kind = $state<'smart' | 'camera'>('camera')
  let smartId = $state(allParts(appState).smartScopes[0].id)
  let cameraId = $state(allParts(appState).cameras[0].id)
  let telescopeId = $state(allParts(appState).telescopes[0].id)

  function create(): void {
    const id = `rig-${crypto.randomUUID()}`
    if (kind === 'smart') {
      const s = parts.smartScopes.find((x) => x.id === smartId)
      if (!s) return
      const ticked = s.filters.filter((f) => f.id !== 'lp')
      oncreate({
        id, name: partName(s), parts: { kind: 'smart', smartId }, mount: 'altaz', minAltDeg: 15,
        filterIds: (ticked.length ? ticked : s.filters.slice(0, 1)).map((f) => f.id), builtIn: false,
      })
      return
    }
    const cam = parts.cameras.find((x) => x.id === cameraId)
    const tel = parts.telescopes.find((x) => x.id === telescopeId)
    if (!cam || !tel) return
    const menu = cam.colour === 'mono' ? MONO_FILTERS : COLOUR_FILTERS
    oncreate({
      id, name: defaultRigName(cam, tel), parts: { kind: 'camera', cameraId, telescopeId, factor: 1 },
      mount: 'eq', minAltDeg: 15, filterIds: menu.filter((f) => f.id !== 'lp').map((f) => f.id), builtIn: false,
    })
  }
</script>

<section class="card" aria-label="New rig">
  <fieldset class="kind">
    <legend>Rig type</legend>
    <label class="check"><input type="radio" name="rig-kind" value="smart" bind:group={kind} />Smart telescope</label>
    <label class="check"><input type="radio" name="rig-kind" value="camera" bind:group={kind} />Camera and telescope</label>
  </fieldset>
  {#if kind === 'smart'}
    <PartPicker label="Smart telescope" parts={parts.smartScopes} value={smartId} onpick={(id) => (smartId = id)} />
  {:else}
    <PartPicker label="Camera" parts={parts.cameras} value={cameraId} onpick={(id) => (cameraId = id)} />
    <PartPicker label="Telescope" parts={parts.telescopes} value={telescopeId} onpick={(id) => (telescopeId = id)} />
  {/if}
  <div class="actions">
    <button type="button" onclick={create}>Create rig</button>
    <button type="button" onclick={oncancel}>Cancel</button>
  </div>
</section>

<style>
  .card { background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 12px; margin: 8px 0; display: grid; gap: 8px; }
  fieldset { border: 1px solid var(--border); border-radius: 6px; margin: 0; padding: 4px 10px 8px; display: grid; gap: 2px; }
  legend { color: var(--text-dim); font-size: 13px; padding: 0 4px; }
  label.check { display: flex; align-items: center; gap: 8px; min-height: 36px; }
  .actions { display: flex; gap: 8px; }
  .actions button { min-height: 40px; }
</style>
