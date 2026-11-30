<script lang="ts">
  import { appState } from '../lib/store/state.svelte'
  import { ensureFilter } from '../lib/store/gear.svelte'
  import type { CameraSpec, Rig, TelescopeSpec } from '../lib/types'
  import RigCard from './RigCard.svelte'
  import AddRig from './AddRig.svelte'
  import PartForm from './PartForm.svelte'
  import OwnParts from './OwnParts.svelte'
  import { allParts } from '../lib/gear/parts'
  import { availableFilters } from '../lib/gear/rig'
  import type { OwnCamera, OwnTelescope } from '../lib/gear/partForm'

  // The part form being shown: a new part (no id) or an edit of an own part.
  let form = $state<{ kind: 'camera' | 'telescope'; id?: string } | null>(null)
  const editing = $derived(form?.id === undefined ? undefined
    : form.kind === 'camera' ? appState.cameras.find((c) => c.id === form!.id) : appState.telescopes.find((t) => t.id === form!.id))

  function saveCamera(v: OwnCamera): void {
    const i = appState.cameras.findIndex((c) => c.id === form?.id)
    // A rewrite drops optional fields the form left blank, so build the whole part.
    if (i >= 0) appState.cameras[i] = { ...v, id: appState.cameras[i].id, source: appState.cameras[i].source, checked: appState.cameras[i].checked, builtIn: false }
    else appState.cameras.push({ ...v, id: `cam-${crypto.randomUUID()}`, source: '', checked: '', builtIn: false })
    // A colour change changes the filter menu; keep each rig on a filter it still has.
    const parts = allParts(appState)
    for (const r of appState.rigs) {
      if (r.parts.kind !== 'camera' || r.parts.cameraId !== (i >= 0 ? appState.cameras[i].id : '')) continue
      const menu = availableFilters(r, parts).map((f) => f.id)
      if (!r.filterIds.some((id) => menu.includes(id)) && menu.length > 0) r.filterIds = [menu[0]]
    }
    ensureFilter()
    form = null
  }

  function saveTelescope(v: OwnTelescope): void {
    const i = appState.telescopes.findIndex((t) => t.id === form?.id)
    if (i >= 0) appState.telescopes[i] = { ...v, id: appState.telescopes[i].id, source: appState.telescopes[i].source, checked: appState.telescopes[i].checked, builtIn: false }
    else appState.telescopes.push({ ...v, id: `scope-${crypto.randomUUID()}`, source: '', checked: '', builtIn: false })
    ensureFilter()
    form = null
  }

  let adding = $state(false)

  function created(rig: Rig): void {
    appState.rigs.push(rig)
    appState.selectedGearId = rig.id
    ensureFilter()
    adding = false
  }
</script>

<main>
  <h2 class="page">Gear</h2>
  {#each appState.rigs as r (r.id)}
    <RigCard rigId={r.id} />
  {/each}
  {#if adding}
    <AddRig oncreate={created} oncancel={() => (adding = false)} />
  {:else}
    <button type="button" class="add" onclick={() => (adding = true)}>+ Add rig</button>
  {/if}

  {#if form}
    {#key form.id ?? form.kind}
      {#if form.kind === 'camera'}
        <PartForm kind="camera" part={editing as CameraSpec | undefined} onsave={saveCamera} oncancel={() => (form = null)} />
      {:else}
        <PartForm kind="telescope" part={editing as TelescopeSpec | undefined} onsave={saveTelescope} oncancel={() => (form = null)} />
      {/if}
    {/key}
  {:else}
    <div class="adds">
      <button type="button" onclick={() => (form = { kind: 'camera' })}>+ Add camera</button>
      <button type="button" onclick={() => (form = { kind: 'telescope' })}>+ Add telescope</button>
    </div>
  {/if}
  <OwnParts onedit={(kind, id) => (form = { kind, id })} />
</main>

<style>
  main { max-width: var(--page-max); margin: 0 auto; padding: 12px 16px 48px; }
  h2.page { font-size: 18px; margin: 0 0 8px; }
  .add { min-height: 40px; margin-top: 8px; }
  .adds { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
  .adds button { min-height: 40px; }
</style>
