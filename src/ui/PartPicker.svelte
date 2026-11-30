<script lang="ts">
  import { partName } from '../lib/gear/rig'

  type Part = { id: string; maker: string; model: string; builtIn: boolean }
  let { label, parts, value, onpick }: { label: string; parts: Part[]; value: string; onpick: (id: string) => void } = $props()

  // Built-in parts first, grouped by maker; the owner's own parts last, under "Yours".
  const groups = $derived.by(() => {
    const byMaker = new Map<string, Part[]>()
    for (const p of parts.filter((x) => x.builtIn)) byMaker.set(p.maker, [...(byMaker.get(p.maker) ?? []), p])
    const out = [...byMaker].map(([maker, items]) => ({ label: maker, items }))
    const own = parts.filter((x) => !x.builtIn)
    if (own.length) out.push({ label: 'Yours', items: own })
    return out
  })
</script>

<label>{label}
  <select aria-label={label} {value} onchange={(e) => onpick(e.currentTarget.value)}>
    {#each groups as g (g.label)}
      <optgroup label={g.label}>
        {#each g.items as p (p.id)}<option value={p.id} selected={p.id === value}>{partName(p)}</option>{/each}
      </optgroup>
    {/each}
  </select>
</label>

<style>
  label { display: grid; gap: 2px; font-size: 13px; color: var(--text-dim); }
  select { width: 100%; min-height: 40px; }
</style>
