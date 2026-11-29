<script lang="ts">
  import { appState } from '../lib/store/state.svelte'
  import { rankingHelp } from '../lib/plan/rankingHelp'

  const help = $derived(rankingHelp(appState.settings))
</script>

<details class="help">
  <summary>{help.title}</summary>
  {#each help.paragraphs as p}<p>{p}</p>{/each}
</details>

<style>
  .help { margin: 8px 0 4px; color: var(--text-dim); font-size: 13px; }
  summary { cursor: pointer; min-height: 36px; display: flex; align-items: center; color: var(--accent-text); }
  p { margin: 0 0 8px; line-height: 1.4; }
</style>
