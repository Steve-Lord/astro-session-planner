// Built-in imaging telescopes. Focal length is the native one; reducers are only those the maker
// sells for that scope with a stated factor (1.0× flatteners are left out). Every figure is from
// the `source` page, checked on the `checked` date.
import type { Reducer, TelescopeSpec } from '../../types';

const CHECKED = '2026-11-29';

function scope(t: Omit<TelescopeSpec, 'checked' | 'builtIn' | 'reducers'> & { reducers?: Reducer[] }): TelescopeSpec {
  return { reducers: [], ...t, checked: CHECKED, builtIn: true };
}

const WO = 'https://support.williamoptics.com/products/';
const WO_SHOP = 'https://williamoptics.com/products/';
// Askar is Sharpstar's brand; its maker pages are on the Sharpstar site.
const ASKAR = 'https://www.sharpstar-optics.com/Products_1/';
const SHARPSTAR = 'https://www.sharpstar-optics.com/Products_1/';
// First Light Optics, Sky-Watcher's UK distributor.
const FLO_ESPRIT = 'https://www.firstlightoptics.com/esprit-professional-refractors/';
const FLO_ED = 'https://www.firstlightoptics.com/ed-pro/';
const CELESTRON = 'https://www.celestron.com/products/';

export const TELESCOPES: TelescopeSpec[] = [
  // William Optics
  scope({ id: 'william-optics-ultracat-76', maker: 'William Optics', model: 'Ultra-Cat 76', apertureMm: 76,
    focalLengthMm: 365, source: `${WO}ultra-cat-76` }),
  scope({ id: 'william-optics-ultracat-108', maker: 'William Optics', model: 'Ultra-Cat 108', apertureMm: 108,
    focalLengthMm: 518, source: `${WO_SHOP}ultra-cat-108-wifd` }),
  scope({ id: 'william-optics-redcat-51-mk2-5', maker: 'William Optics', model: 'RedCat 51 MK2.5', apertureMm: 51,
    focalLengthMm: 250, source: `${WO_SHOP}redcat-51-ii` }),
  scope({ id: 'william-optics-redcat-71', maker: 'William Optics', model: 'RedCat 71', apertureMm: 71,
    focalLengthMm: 348, source: `${WO_SHOP}redcat-71` }),
  scope({ id: 'william-optics-minicat-51', maker: 'William Optics', model: 'MiniCat 51', apertureMm: 51,
    focalLengthMm: 178, source: `${WO}minicat-51-wifd` }),
  scope({ id: 'william-optics-cat-61', maker: 'William Optics', model: 'Cat 61', apertureMm: 61,
    focalLengthMm: 300, source: `${WO_SHOP}cat-61` }),
  scope({ id: 'william-optics-cat-71', maker: 'William Optics', model: 'Cat 71', apertureMm: 71,
    focalLengthMm: 350, source: `${WO}cat-71-wifd` }),
  scope({ id: 'william-optics-cat-91', maker: 'William Optics', model: 'Cat 91', apertureMm: 91,
    focalLengthMm: 448, source: `${WO}cat-91-wifd` }),
  scope({ id: 'william-optics-pleiades-68', maker: 'William Optics', model: 'Pleiades 68', apertureMm: 68,
    focalLengthMm: 260, source: `${WO}pleiades-68` }),
  scope({ id: 'william-optics-pleiades-111', maker: 'William Optics', model: 'Pleiades 111', apertureMm: 111,
    focalLengthMm: 528, source: `${WO}pleiades-111` }),
  scope({ id: 'william-optics-zenithstar-61-ii', maker: 'William Optics', model: 'Zenithstar 61 II', apertureMm: 61,
    focalLengthMm: 360, reducers: [{ name: 'Flat61R 0.8×', factor: 0.8 }], source: `${WO_SHOP}zenithstar-61ii` }),
  scope({ id: 'william-optics-zenithstar-73-iii', maker: 'William Optics', model: 'Zenithstar 73 III', apertureMm: 73,
    focalLengthMm: 430, reducers: [{ name: 'Flat73R 0.8×', factor: 0.8 }], source: `${WO}zenithstar-73-iii` }),
  scope({ id: 'william-optics-gt71-ii', maker: 'William Optics', model: 'Gran Turismo 71 II', apertureMm: 71,
    focalLengthMm: 419, reducers: [{ name: 'Flat6A III 0.8×', factor: 0.8 }], source: `${WO}gran-turismo-71-ii` }),
  scope({ id: 'william-optics-gt81-iv', maker: 'William Optics', model: 'Gran Turismo 81 IV', apertureMm: 81,
    focalLengthMm: 478, reducers: [{ name: 'Flat6A III 0.8×', factor: 0.8 }], source: `${WO}gran-turismo-81-iv` }),
  scope({ id: 'william-optics-fluorostar-91', maker: 'William Optics', model: 'FluoroStar 91', apertureMm: 91,
    focalLengthMm: 540,
    reducers: [{ name: 'Flat6A III 0.8×', factor: 0.8 }, { name: 'Ultra Flat 91 0.79×', factor: 0.79 }],
    source: `${WO}fluorostar-91` }),
  scope({ id: 'william-optics-fluorostar-120', maker: 'William Optics', model: 'FluoroStar 120', apertureMm: 120,
    focalLengthMm: 780, reducers: [{ name: 'Flat7A 0.8×', factor: 0.8 }], source: `${WO}fluorostar-120` }),
  scope({ id: 'william-optics-fluorostar-132', maker: 'William Optics', model: 'FluoroStar 132', apertureMm: 132,
    focalLengthMm: 910,
    reducers: [
      { name: 'Ultra Flat 132 0.79×', factor: 0.79 },
      { name: 'Flat7A 0.8×', factor: 0.8 },
      { name: 'Flat8 0.72×', factor: 0.72 },
    ],
    source: `${WO}fluorostar-132` }),

  // Askar
  scope({ id: 'askar-sqa55', maker: 'Askar', model: 'SQA55', apertureMm: 55, focalLengthMm: 264,
    source: `${ASKAR}SQA55.html` }),
  scope({ id: 'askar-sqa85', maker: 'Askar', model: 'SQA85', apertureMm: 85, focalLengthMm: 408,
    source: `${ASKAR}SQA85.html` }),
  scope({ id: 'askar-fra400', maker: 'Askar', model: 'FRA400', apertureMm: 72, focalLengthMm: 400,
    reducers: [{ name: '0.7× reducer', factor: 0.7 }], source: `${ASKAR}34.html` }),
  scope({ id: 'askar-71f', maker: 'Askar', model: '71F', apertureMm: 71, focalLengthMm: 490,
    reducers: [{ name: '0.75× reducer', factor: 0.75 }], source: `${ASKAR}101.html` }),
  scope({ id: 'askar-91f', maker: 'Askar', model: '91F', apertureMm: 91, focalLengthMm: 609,
    reducers: [{ name: '0.75× reducer', factor: 0.75 }], source: `${ASKAR}91F.html` }),
  scope({ id: 'askar-103apo', maker: 'Askar', model: '103APO', apertureMm: 103, focalLengthMm: 700.4,
    reducers: [{ name: '0.8× reducer', factor: 0.8 }, { name: '0.6× reducer', factor: 0.6 }],
    source: `${ASKAR}79.html` }),
  scope({ id: 'askar-120apo', maker: 'Askar', model: '120APO', apertureMm: 120, focalLengthMm: 840,
    reducers: [{ name: '0.8× reducer', factor: 0.8 }], source: `${ASKAR}84.html` }),
  scope({ id: 'askar-140apo', maker: 'Askar', model: '140APO', apertureMm: 140, focalLengthMm: 980,
    reducers: [{ name: '0.8× reducer', factor: 0.8 }], source: `${ASKAR}90.html` }),
  scope({ id: 'askar-130phq', maker: 'Askar', model: '130PHQ', apertureMm: 130, focalLengthMm: 1000,
    reducers: [{ name: '0.7× reducer', factor: 0.7 }], source: `${ASKAR}78.html` }),

  // Sky-Watcher
  scope({ id: 'sky-watcher-esprit-60edx', maker: 'Sky-Watcher', model: 'Esprit 60EDX', apertureMm: 60,
    focalLengthMm: 360, reducers: [{ name: '0.75× reducer', factor: 0.75 }],
    source: `${FLO_ESPRIT}sky-watcher-esprit-60edx-ota.html` }),
  scope({ id: 'sky-watcher-esprit-70edx', maker: 'Sky-Watcher', model: 'Esprit 70EDX', apertureMm: 70,
    focalLengthMm: 455, source: `${FLO_ESPRIT}sky-watcher-esprit-70edx-ota.html` }),
  scope({ id: 'sky-watcher-esprit-80edx', maker: 'Sky-Watcher', model: 'Esprit 80EDX', apertureMm: 80,
    focalLengthMm: 400, source: `${FLO_ESPRIT}sky-watcher-esprit-80edx-ota.html` }),
  scope({ id: 'sky-watcher-esprit-100edx', maker: 'Sky-Watcher', model: 'Esprit 100EDX', apertureMm: 100,
    focalLengthMm: 550, source: `${FLO_ESPRIT}sky-watcher-esprit-100edx-ota.html` }),
  scope({ id: 'sky-watcher-esprit-120edx', maker: 'Sky-Watcher', model: 'Esprit 120EDX', apertureMm: 120,
    focalLengthMm: 840, reducers: [{ name: '0.77× reducer', factor: 0.77 }],
    source: `${FLO_ESPRIT}sky-watcher-esprit-120edx-ota.html` }),
  scope({ id: 'sky-watcher-esprit-150edx', maker: 'Sky-Watcher', model: 'Esprit 150EDX', apertureMm: 150,
    focalLengthMm: 1050, reducers: [{ name: '0.77× reducer', factor: 0.77 }],
    source: `${FLO_ESPRIT}sky-watcher-esprit-150edx-ota.html` }),
  scope({ id: 'sky-watcher-evostar-72edx', maker: 'Sky-Watcher', model: 'Evostar 72EDX', apertureMm: 72,
    focalLengthMm: 420, reducers: [{ name: '0.85× reducer', factor: 0.85 }],
    source: `${FLO_ED}skywatcher-evostar-72edx-ota.html` }),
  scope({ id: 'sky-watcher-evostar-80edx', maker: 'Sky-Watcher', model: 'Evostar 80EDX', apertureMm: 80,
    focalLengthMm: 600, reducers: [{ name: '0.85× reducer', factor: 0.85 }],
    source: `${FLO_ED}sky-watcher-evostar-80edx-ota.html` }),
  scope({ id: 'sky-watcher-evostar-100edx', maker: 'Sky-Watcher', model: 'Evostar 100EDX', apertureMm: 100,
    focalLengthMm: 700, source: `${FLO_ED}sky-watcher-evostar-100edx-ota.html` }),
  scope({ id: 'sky-watcher-evostar-120edx', maker: 'Sky-Watcher', model: 'Evostar 120EDX', apertureMm: 120,
    focalLengthMm: 900, reducers: [{ name: '0.85× reducer', factor: 0.85 }],
    source: `${FLO_ED}sky-watcher-evostar-120edx-ota.html` }),
  scope({ id: 'sky-watcher-evostar-150edx', maker: 'Sky-Watcher', model: 'Evostar 150EDX', apertureMm: 150,
    focalLengthMm: 1200, reducers: [{ name: '0.77× reducer', factor: 0.77 }],
    source: `${FLO_ED}sky-watcher-evostar-150edx-ota.html` }),

  // Sharpstar
  scope({ id: 'sharpstar-13028hnt', maker: 'Sharpstar', model: '13028HNT', apertureMm: 130, focalLengthMm: 364,
    source: `${SHARPSTAR}13028HNT-AL.html` }),
  scope({ id: 'sharpstar-15028hnt', maker: 'Sharpstar', model: '15028HNT', apertureMm: 150, focalLengthMm: 420,
    source: `${SHARPSTAR}15028HNT-AL.html` }),
  scope({ id: 'sharpstar-sca260', maker: 'Sharpstar', model: 'SCA260', apertureMm: 260, focalLengthMm: 1300,
    source: `${SHARPSTAR}25.html` }),

  // Celestron
  scope({ id: 'celestron-rasa-6', maker: 'Celestron', model: 'RASA 6', apertureMm: 152, focalLengthMm: 335,
    source: `${CELESTRON}6-rowe-ackermann-schmidt-astrograph-rasa-6-optical-tube-assembly-cg-5-dovetail` }),
  scope({ id: 'celestron-rasa-8', maker: 'Celestron', model: 'RASA 8', apertureMm: 203, focalLengthMm: 400,
    source: `${CELESTRON}8-rowe-ackermann-schmidt-astrograph-rasa-8-optical-tube-assembly-cge-dovetail` }),
  scope({ id: 'celestron-rasa-11', maker: 'Celestron', model: 'RASA 11', apertureMm: 279, focalLengthMm: 620,
    source: `${CELESTRON}11-rowe-ackermann-schmidt-astrograph-rasa-11-v2-optical-tube-assembly-cge-dovetail` }),
];
