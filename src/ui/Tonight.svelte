<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { appState, loadError, ui } from '../lib/store/state.svelte'
  import { night } from '../lib/store/night.svelte'
  import { weather } from '../lib/store/weather.svelte'
  import { cloudStatus, windowCloud } from '../lib/weather/cloud'
  import { currentPlatform, needsInstallHint } from '../lib/platform'
  import { formatLocal } from '../lib/astro/time'
  import type { Gear, Site } from '../lib/types'
  import TargetRow from './TargetRow.svelte'
  import HiddenList from './HiddenList.svelte'
  import TargetDetail from './TargetDetail.svelte'
  import NightControls from './NightControls.svelte'
  import RankingHelp from './RankingHelp.svelte'
  import { parseDetailHash } from '../lib/detailHash'
  import { detailInput, detailTarget } from '../lib/store/detailView.svelte'

  const PAGE = 50

  // Score order is the plan's own; time order is a sorted copy (the Sky dome reads the plan itself).
  const ordered = $derived.by(() => {
    const entries = night.plan?.entries ?? []
    if (appState.tonightSort !== 'time') return entries
    return [...entries].sort((a, b) => a.best.start - b.best.start || b.score - a.score)
  })

  const site: Site | undefined = $derived(appState.sites.find((s) => s.id === appState.selectedSiteId))
  const gear: Gear | undefined = $derived(appState.gear.find((g) => g.id === appState.selectedGearId))

  let shown = $state(PAGE)
  let loadErrorOpen = $state(loadError !== null)

  // A new plan starts back at the first page.
  $effect(() => {
    void night.plan
    shown = PAGE
  })

  // Detail screen: the list stays mounted (hidden) so its scroll and plan survive.
  // A detail opened from the Sky tab (from=sky) belongs to that tab, not here.
  const tonightDetail = () => {
    const d = parseDetailHash(location.hash)
    return d && d.from !== 'sky' ? d : null
  }
  let detailId = $state<string | null>(tonightDetail()?.id ?? null)
  let openedInApp = false
  let savedScroll = 0

  function syncDetail(first: boolean): void {
    const d = tonightDetail()
    if (d) {
      if (d.date && (first || d.date !== night.date)) { night.date = d.date; night.picked = true }
      if (detailId === null) {
        savedScroll = window.scrollY
        openedInApp = !first
        tick().then(() => window.scrollTo(0, 0))
      }
      detailId = d.id
    } else if (detailId !== null) {
      detailId = null
      if (parseDetailHash(location.hash)?.from === 'sky') return
      if (location.hash === '' || location.hash === '#tonight') tick().then(() => window.scrollTo(0, savedScroll))
    }
  }

  function closeDetail(): void {
    if (openedInApp) history.back()
    else location.hash = '#tonight'
  }

  onMount(() => {
    syncDetail(true)
    const onHash = () => syncDetail(false)
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  })

  // I4: iOS Safari tabs can lose storage after 7 days unvisited; suggest installing (once).
  const IOS_HINT = 'ios-install'
  const iosHint = needsInstallHint(currentPlatform())
  function dismissIosHint(): void {
    if (!appState.dismissed.includes(IOS_HINT)) appState.dismissed.push(IOS_HINT)
  }

  const target = $derived(detailTarget(detailId))
  const input = $derived(detailInput(site, gear))

  function pct(x: number): number { return Math.round(x * 100) }

  const cloudLine = $derived.by(() => {
    if (!site || !appState.cloudForecast || !night.plan) return null
    const f = weather.forecast
    const line = cloudStatus({
      forecast: f, failed: weather.failed, online: weather.online,
      night: night.plan.darkWindow, now: Date.now(), timezone: site.timezone,
    })
    // "As of" only when at least one shown row carries a figure.
    if (f && line?.startsWith('Cloud forecast as of') && !ordered.slice(0, shown).some((e) => windowCloud(f, e.best) !== null)) {
      return 'Cloud forecast not available for this date'
    }
    return line
  })

  const summary = $derived.by(() => {
    const plan = night.plan
    if (!plan || !site) return ''
    const tz = site.timezone
    const label = plan.darkSunAltUsed === -12 ? 'Nautical dark' : 'Dark'
    const dark = plan.darkWindow
      ? `${label} ${formatLocal(plan.darkWindow.start, tz)}–${formatLocal(plan.darkWindow.end, tz)}`
      : 'No dark window'
    const m = plan.moon
    const parts: string[] = []
    if (m.rise !== null) parts.push(`rises ${formatLocal(m.rise, tz)}`)
    if (m.set !== null) parts.push(`sets ${formatLocal(m.set, tz)}`)
    return `${dark} · Moon ${pct(m.illumination)}%${parts.length ? ' ' + parts.join(', ') : ''}`
  })
</script>

<main>
  <h2 class="page">Tonight</h2>

  {#if loadError && loadErrorOpen}
    <div class="banner error" role="alert">
      <span>{loadError}</span>
      <button type="button" aria-label="Dismiss message" onclick={() => (loadErrorOpen = false)}>✕</button>
    </div>
  {/if}
  {#if night.runError}
    <div class="banner error" role="alert">
      <span>{night.runError}</span>
      <button type="button" aria-label="Dismiss error" onclick={() => (night.runError = null)}>✕</button>
    </div>
  {/if}

  {#if iosHint && appState.sites.length > 0 && !appState.dismissed.includes(IOS_HINT)}
    <div class="banner info" role="status">
      <span>Add to Home Screen to keep your sites — and export a backup in <a href="#settings">Settings</a>.</span>
      <button type="button" aria-label="Dismiss install hint" onclick={dismissIosHint}>✕</button>
    </div>
  {/if}

  {#if !site}
    <p>No site yet. <a href="#sites">Add a site</a> to see tonight's targets.</p>
  {:else}
    {#if detailId === null}
    {#if site.horizon === null}
      <div class="banner warn" role="status">
        <span>No horizon set for this site — obstructions are ignored.
          <a href="#sites" onclick={() => (ui.editHorizonFor = site.id)}>Set the horizon</a></span>
      </div>
    {/if}
    <NightControls />
    {/if}

    {#if detailId !== null}
      {#if target === undefined || !input}
        <p class="status" role="status">Loading…</p>
      {:else}
        <TargetDetail {target} {input} onback={closeDetail} />
      {/if}
    {/if}

    <div hidden={detailId !== null}>
    {#if night.planning}
      <p class="status" role="status">Planning…</p>
    {:else if night.plan}
      <p class="summary">{summary}</p>
      {#if cloudLine}<p class="cloud-status" role="status">{cloudLine}</p>{/if}
      {#if !night.plan.darkWindow}
        <div class="banner warn" role="status">No usable darkness tonight (Sun never below −12°).</div>
      {:else if night.plan.noAstroDark}
        <div class="banner warn" role="status">No astronomical darkness tonight — using nautical twilight (Sun below −12°).</div>
      {/if}
      {#if night.plan.entries.length === 0}
        <p class="status">No targets are usable this night.</p>
      {:else}
        <RankingHelp />
        <div class="sort seg" role="group" aria-label="Sort order">
          <span class="sort-label">Sort:</span>
          <button type="button" aria-pressed={appState.tonightSort === 'score'} onclick={() => (appState.tonightSort = 'score')}>score</button>
          <button type="button" aria-pressed={appState.tonightSort === 'time'} onclick={() => (appState.tonightSort = 'time')}>time</button>
        </div>
        <ol class="entries">
          {#each ordered.slice(0, shown) as e, i (e.target.id)}
            <TargetRow entry={e} rank={i + 1} timezone={site.timezone} date={night.date}
              cloud={weather.forecast ? windowCloud(weather.forecast, e.best) : null} />
          {/each}
        </ol>
        {#if night.plan.entries.length > shown}
          <button type="button" onclick={() => (shown += PAGE)}>Show more ({night.plan.entries.length - shown} left)</button>
        {/if}
      {/if}
      <section class="hidden" aria-label="Hidden targets">
        <h2>Hidden</h2>
        <HiddenList label="Blocked / low" targets={night.plan.hidden.blocked} date={night.date} />
        <HiddenList label="Too small" targets={night.plan.hidden['too-small']} date={night.date} />
        <HiddenList label="Too faint" targets={night.plan.hidden['too-faint']} date={night.date} />
      </section>
    {:else if !night.runError}
      <p class="status" role="status">Planning…</p>
    {/if}
    </div>
  {/if}
</main>

<style>
  main { max-width: var(--page-max); margin: 0 auto; padding: 12px 16px 48px; }
  h2 { font-size: 16px; margin: 20px 0 6px; }
  h2.page { font-size: 18px; margin: 0 0 8px; }
  .summary { color: var(--text); margin: 12px 0 4px; }
  .cloud-status { color: var(--text-dim); font-size: 13px; margin: 0 0 4px; }
  .sort { display: flex; align-items: center; gap: 4px; margin: 8px 0 4px; color: var(--text-dim); font-size: 13px; }
  .sort-label { margin-right: 4px; }
  .sort button { background: transparent; color: var(--text-dim); border: 1px solid var(--border); border-radius: 6px; padding: 0 14px; min-height: 36px; font: inherit; cursor: pointer; }
  .sort button[aria-pressed='true'] { background: var(--surface-2); color: var(--accent-text); }
  .status { color: var(--text-dim); }
  .entries { list-style: none; margin: 0 0 12px; padding: 0; }
</style>
