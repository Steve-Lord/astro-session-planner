import type { Settings } from '../types'
import { WEIGHTS as W } from './score'
import { MIN_RUN_MS } from './visibility'

const FIT = W.fit
const pct = (x: number) => `${Math.round(x * 100)}%`

/** Plain-English explanation of the ranking, with every number taken from the live constants. */
export function rankingHelp(settings: Settings): { title: string; paragraphs: string[] } {
  const limit = settings.faintLimitMag
  return {
    title: 'How is this ranked?',
    paragraphs: [
      `Each target gets five factors, each between 0 and 1. They are multiplied together and shown out of 100, so a score of 60 is twice as good as a score of 30, and any factor of 0 rules a target out.`,
      `Hours: the total time the target is usable tonight across the dark window. Stretches shorter than ${MIN_RUN_MS / 60000} minutes don't count. ${W.hoursFull} h or more earns the full 1; less earns a proportion of it.`,
      `Altitude: the highest point the target reaches while it is usable. It is 0 at ${W.altitudeFloorDeg}° and reaches 1 at ${W.altitudeFullDeg}°, because low targets sit in thicker, murkier air.`,
      `Fit: how well the target suits your Seestar's frame. A good fit is ${W.fit.good}, a tight one ${W.fit.tight}, an unknown size ${FIT['size-unknown']}, and a mosaic ${W.fit.mosaic} divided by the square root of the number of panels. Targets too small for the frame are hidden, and small ones ramp up from ${W.smallFillMin} until they fill ${pct(W.smallFillFull)} of the frame's long side.`,
      `Contrast: how much fainter the target is than the sky, in magnitudes, averaged over its best window (smaller is better). It scores 1 at ${W.contrastFullMag} mag fainter than the sky or less, falling to ${W.contrastAtLimit} at your faint limit of ${limit} mag. Past that limit it counts as too faint and is hidden. If a target's brightness is unknown it gets a fixed ${W.unknownContrast}, so it is listed but kept off the top.`,
      `Moon: only for targets of unknown brightness, when the Moon is above ${pct(W.moonIllumThreshold)} lit and up during the target's best window. It scales with how far away the Moon is, from ${W.moonMin} when it is within ${W.moonSepZeroDeg + W.moonMin * W.moonSepSpanDeg}° up to 1 at ${W.moonSepZeroDeg + W.moonSepSpanDeg}° or more. For every other target the Moon is already counted in Contrast, so this factor is 1.`,
      `The sky glow comes from your site: the Bortle class or SQM reading you entered gives the baseline darkness. Then, at every 5-minute step, moonlight is added using the Moon's phase, how high the Moon is, how high the target is, and how far apart they are. Finally your filter is applied: a dual-band or narrowband filter makes emission nebulae stand out much more, helps mixed targets about half as much, and costs broadband targets a little light.`,
      `Time when moonlight would make the target too faint (past ${limit} mag) does not count as usable. That shortens the Hours, can move the best window, and hides a target entirely if nothing is left. A target that is very good before moonrise is judged on that time, not on the whole night.`,
    ],
  }
}
