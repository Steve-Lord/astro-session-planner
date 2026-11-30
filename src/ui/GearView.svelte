<script lang="ts">
  import { appState } from '../lib/store/state.svelte'
  import { ensureFilter } from '../lib/store/gear.svelte'
  import type { Rig } from '../lib/types'
  import RigCard from './RigCard.svelte'
  import AddRig from './AddRig.svelte'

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
</main>

<style>
  main { max-width: var(--page-max); margin: 0 auto; padding: 12px 16px 48px; }
  h2.page { font-size: 18px; margin: 0 0 8px; }
  .add { min-height: 40px; margin-top: 8px; }
</style>
