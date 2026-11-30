<script lang="ts">
  import { appState } from '../lib/store/state.svelte'
  import { partName } from '../lib/gear/rig'

  type Kind = 'camera' | 'telescope'
  let { onedit }: { onedit: (kind: Kind, id: string) => void } = $props()

  const items = $derived([
    ...appState.cameras.map((p) => ({ kind: 'camera' as Kind, p })),
    ...appState.telescopes.map((p) => ({ kind: 'telescope' as Kind, p })),
  ])
  let refused = $state<Record<string, string>>({})

  function remove(kind: Kind, id: string): void {
    const users = appState.rigs.filter((r) => r.parts.kind === 'camera' && (kind === 'camera' ? r.parts.cameraId : r.parts.telescopeId) === id)
    if (users.length > 0) {
      refused[id] = `Used by ${users.map((r) => r.name).join(', ')}`
      return
    }
    const list = kind === 'camera' ? appState.cameras : appState.telescopes
    const i = list.findIndex((x) => x.id === id)
    if (i >= 0) list.splice(i, 1)
    delete refused[id]
  }
</script>

<section aria-label="Your cameras and telescopes">
  <h3>Your cameras and telescopes</h3>
  {#if items.length === 0}
    <p class="note">None yet.</p>
  {:else}
    <ul>
      {#each items as { kind, p } (p.id)}
        <li aria-label={partName(p)}>
          <span class="name">{partName(p)} <span class="kind">({kind})</span></span>
          <span class="actions">
            <button type="button" onclick={() => onedit(kind, p.id)}>Edit</button>
            <button type="button" onclick={() => remove(kind, p.id)}>Delete</button>
          </span>
          {#if refused[p.id]}<p class="error" role="alert">{refused[p.id]}</p>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  h3 { font-size: 16px; margin: 16px 0 4px; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
  li { background: var(--surface); border: 1px solid var(--border); border-radius: 8px; padding: 8px 12px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
  .kind, .note { color: var(--text-dim); font-size: 13px; }
  .actions { display: flex; gap: 8px; }
  button { min-height: 40px; }
  .error { flex-basis: 100%; margin: 0; color: var(--bad, #e66); font-size: 13px; }
</style>
