// Built-in astro cameras. Every figure is from the `source` page, checked on the `checked` date.
// Sensor mm is given only where the page publishes it; otherwise the planner uses pixels × pixel size.
import type { CameraSpec } from '../../types';

const CHECKED = '2026-11-29';

function cam(c: Omit<CameraSpec, 'checked' | 'builtIn'>): CameraSpec {
  return { ...c, checked: CHECKED, builtIn: true };
}

const ZWO_2600_PRO = 'https://www.zwoastro.com/product/new-asi2600mm-mc-pro/';
const ZWO_533_PRO = 'https://www.zwoastro.com/product/asi533-pro-series/';
const ZWO_294_PRO = 'https://www.zwoastro.com/product/asi294/';
const ZWO_183_PRO = 'https://www.zwoastro.com/product/asi183/';
const ZWO_6200_PRO = 'https://www.zwoastro.com/product/asi6200/';
const QHY_268 = 'https://www.qhyccd.com/astronomical-camera-qhy268/';
const QHY_183 = 'https://www.qhyccd.com/astronomical-camera-qhy183/';
const PO = 'https://player-one-astronomy.com/product/';
const TT = 'https://www.touptekastro.com/products/';

export const CAMERAS: CameraSpec[] = [
  // ZWO
  cam({ id: 'zwo-asi2600mc-air', maker: 'ZWO', model: 'ASI2600MC Air', colour: 'colour', pixelUm: 3.76,
    pixelsW: 6248, pixelsH: 4176, sensorWmm: 23.5, sensorHmm: 15.7,
    source: 'https://www.zwoastro.com/product/zwo-asi2600mc-air/' }),
  cam({ id: 'zwo-asi2600mc-pro', maker: 'ZWO', model: 'ASI2600MC Pro', colour: 'colour', pixelUm: 3.76,
    pixelsW: 6248, pixelsH: 4176, sensorWmm: 23.5, sensorHmm: 15.7, source: ZWO_2600_PRO }),
  cam({ id: 'zwo-asi2600mm-pro', maker: 'ZWO', model: 'ASI2600MM Pro', colour: 'mono', pixelUm: 3.76,
    pixelsW: 6248, pixelsH: 4176, sensorWmm: 23.5, sensorHmm: 15.7, source: ZWO_2600_PRO }),
  cam({ id: 'zwo-asi533mc-pro', maker: 'ZWO', model: 'ASI533MC Pro', colour: 'colour', pixelUm: 3.76,
    pixelsW: 3008, pixelsH: 3008, sensorWmm: 11.31, sensorHmm: 11.31, source: ZWO_533_PRO }),
  cam({ id: 'zwo-asi533mm-pro', maker: 'ZWO', model: 'ASI533MM Pro', colour: 'mono', pixelUm: 3.76,
    pixelsW: 3008, pixelsH: 3008, sensorWmm: 11.31, sensorHmm: 11.31, source: ZWO_533_PRO }),
  cam({ id: 'zwo-asi585mc', maker: 'ZWO', model: 'ASI585MC', colour: 'colour', pixelUm: 2.9,
    pixelsW: 3840, pixelsH: 2160, sensorWmm: 11.2, sensorHmm: 6.3,
    source: 'https://www.zwoastro.com/product/asi585mc-mm/' }),
  cam({ id: 'zwo-asi585mc-pro', maker: 'ZWO', model: 'ASI585MC Pro', colour: 'colour', pixelUm: 2.9,
    pixelsW: 3840, pixelsH: 2160, sensorWmm: 11.2, sensorHmm: 6.3,
    source: 'https://www.zwoastro.com/product/asi585mc-mm-pro/' }),
  cam({ id: 'zwo-asi294mc-pro', maker: 'ZWO', model: 'ASI294MC Pro', colour: 'colour', pixelUm: 4.63,
    pixelsW: 4144, pixelsH: 2822, sensorWmm: 19.1, sensorHmm: 13.0, source: ZWO_294_PRO }),
  // The MM Pro's published native (bin 1) mode.
  cam({ id: 'zwo-asi294mm-pro', maker: 'ZWO', model: 'ASI294MM Pro', colour: 'mono', pixelUm: 2.3,
    pixelsW: 8288, pixelsH: 5644, sensorWmm: 19.1, sensorHmm: 13.0, source: ZWO_294_PRO }),
  cam({ id: 'zwo-asi183mc-pro', maker: 'ZWO', model: 'ASI183MC Pro', colour: 'colour', pixelUm: 2.4,
    pixelsW: 5496, pixelsH: 3672, sensorWmm: 13.2, sensorHmm: 8.8, source: ZWO_183_PRO }),
  cam({ id: 'zwo-asi183mm-pro', maker: 'ZWO', model: 'ASI183MM Pro', colour: 'mono', pixelUm: 2.4,
    pixelsW: 5496, pixelsH: 3672, sensorWmm: 13.2, sensorHmm: 8.8, source: ZWO_183_PRO }),
  // Discontinued; ZWO no longer has a page, so a named retailer's listing is the source.
  cam({ id: 'zwo-asi1600mm-pro', maker: 'ZWO', model: 'ASI1600MM Pro', colour: 'mono', pixelUm: 3.8,
    pixelsW: 4656, pixelsH: 3520,
    source: 'https://www.glagencies.co.za/product/zwo-asi1600mm-pro-cooled-mono-astronomy-camera/' }),
  cam({ id: 'zwo-asi6200mc-pro', maker: 'ZWO', model: 'ASI6200MC Pro', colour: 'colour', pixelUm: 3.76,
    pixelsW: 9576, pixelsH: 6388, sensorWmm: 36, sensorHmm: 24, source: ZWO_6200_PRO }),
  cam({ id: 'zwo-asi6200mm-pro', maker: 'ZWO', model: 'ASI6200MM Pro', colour: 'mono', pixelUm: 3.76,
    pixelsW: 9576, pixelsH: 6388, sensorWmm: 36, sensorHmm: 24, source: ZWO_6200_PRO }),
  cam({ id: 'zwo-asi2400mc-pro', maker: 'ZWO', model: 'ASI2400MC Pro', colour: 'colour', pixelUm: 5.94,
    sensorWmm: 36, sensorHmm: 24, source: 'https://www.zwoastro.com/product/asi2400mc-pro/' }),
  cam({ id: 'zwo-asi4400mc-pro', maker: 'ZWO', model: 'ASI4400MC Pro', colour: 'colour', pixelUm: 4.4,
    sensorWmm: 36, sensorHmm: 24, source: 'https://www.zwoastro.com/product/asi4400mc-pro/' }),

  // QHYCCD
  cam({ id: 'qhyccd-qhy268c', maker: 'QHYCCD', model: 'QHY268C', colour: 'colour', pixelUm: 3.76,
    pixelsW: 6252, pixelsH: 4176, source: QHY_268 }),
  cam({ id: 'qhyccd-qhy268m', maker: 'QHYCCD', model: 'QHY268M', colour: 'mono', pixelUm: 3.76,
    pixelsW: 6252, pixelsH: 4176, source: QHY_268 }),
  cam({ id: 'qhyccd-qhy600m', maker: 'QHYCCD', model: 'QHY600M', colour: 'mono', pixelUm: 3.76,
    pixelsW: 9576, pixelsH: 6388, sensorWmm: 36, sensorHmm: 24,
    source: 'https://www.qhyccd.com/astronomical-camera-qhy600/' }),
  cam({ id: 'qhyccd-qhy183c', maker: 'QHYCCD', model: 'QHY183C', colour: 'colour', pixelUm: 2.4,
    pixelsW: 5544, pixelsH: 3684, sensorWmm: 13.3, sensorHmm: 8.87, source: QHY_183 }),
  cam({ id: 'qhyccd-qhy183m', maker: 'QHYCCD', model: 'QHY183M', colour: 'mono', pixelUm: 2.4,
    pixelsW: 5544, pixelsH: 3684, sensorWmm: 13.3, sensorHmm: 8.87, source: QHY_183 }),
  // Standard (binned) mode; the extended mode gives 2.315 µm pixels over the same sensor.
  cam({ id: 'qhyccd-qhy294m-pro', maker: 'QHYCCD', model: 'QHY294M Pro', colour: 'mono', pixelUm: 4.63,
    pixelsW: 4164, pixelsH: 2796, sensorWmm: 19.28, sensorHmm: 12.95,
    source: 'https://www.qhyccd.com/astronomical-camera-qhy294/' }),
  cam({ id: 'qhyccd-qhy367c-pro', maker: 'QHYCCD', model: 'QHY367C Pro', colour: 'colour', pixelUm: 4.88,
    pixelsW: 7376, pixelsH: 4938, sensorWmm: 36, sensorHmm: 24,
    source: 'https://www.qhyccd.com/astronomical-camera-qhy367/' }),

  // Player One
  cam({ id: 'player-one-poseidon-c-pro', maker: 'Player One', model: 'Poseidon-C Pro', colour: 'colour',
    pixelUm: 3.76, pixelsW: 6252, pixelsH: 4176,
    source: `${PO}poseidon-c-pro-imx571-usb3-0-color-cooled-camera/` }),
  cam({ id: 'player-one-poseidon-m-pro', maker: 'Player One', model: 'Poseidon-M Pro', colour: 'mono',
    pixelUm: 3.76, pixelsW: 6252, pixelsH: 4176,
    source: `${PO}poseidon-m-pro-imx571-usb3-0-mono-cooled-camera/` }),
  cam({ id: 'player-one-ares-c-pro', maker: 'Player One', model: 'Ares-C Pro', colour: 'colour',
    pixelUm: 3.76, pixelsW: 3008, pixelsH: 3008, source: `${PO}ares-c-pro-usb3-0-color-camera-imx533/` }),
  cam({ id: 'player-one-ares-m-pro', maker: 'Player One', model: 'Ares-M Pro', colour: 'mono',
    pixelUm: 3.76, pixelsW: 3008, pixelsH: 3008, source: `${PO}ares-m-pro-usb3-0-mono-camera-imx533/` }),
  cam({ id: 'player-one-artemis-c-pro', maker: 'Player One', model: 'Artemis-C Pro', colour: 'colour',
    pixelUm: 4.63, pixelsW: 4144, pixelsH: 2824,
    source: `${PO}artemis-c-pro-imx294-usb3-0-color-cooled-camera/` }),
  cam({ id: 'player-one-uranus-c-pro', maker: 'Player One', model: 'Uranus-C Pro', colour: 'colour',
    pixelUm: 2.9, pixelsW: 3856, pixelsH: 2180, source: `${PO}uranus-c-pro-usb3-0-color-camera-imx585/` }),
  cam({ id: 'player-one-zeus-455m-pro', maker: 'Player One', model: 'Zeus 455M Pro', colour: 'mono',
    pixelUm: 3.76, pixelsW: 9576, pixelsH: 6388,
    source: `${PO}zeus-455m-pro-imx455-usb3-0-mono-cooled-camera/` }),
  cam({ id: 'player-one-zeus-455c-pro', maker: 'Player One', model: 'Zeus 455C Pro', colour: 'colour',
    pixelUm: 3.76, pixelsW: 9576, pixelsH: 6388,
    source: `${PO}zeus-455c-pro-imx455-usb3-0-color-cooled-camera/` }),

  // ToupTek
  cam({ id: 'touptek-atr2600c', maker: 'ToupTek', model: 'ATR2600C', colour: 'colour', pixelUm: 3.76,
    pixelsW: 6224, pixelsH: 4168, source: `${TT}atr2600c` }),
  cam({ id: 'touptek-atr2600m', maker: 'ToupTek', model: 'ATR2600M', colour: 'mono', pixelUm: 3.76,
    pixelsW: 6224, pixelsH: 4168, source: `${TT}atr2600m` }),
  cam({ id: 'touptek-atr533c', maker: 'ToupTek', model: 'ATR533C', colour: 'colour', pixelUm: 3.76,
    pixelsW: 3008, pixelsH: 3008, source: `${TT}atr533c` }),
  cam({ id: 'touptek-atr585c', maker: 'ToupTek', model: 'ATR585C', colour: 'colour', pixelUm: 2.9,
    pixelsW: 3840, pixelsH: 2160, source: `${TT}atr585c` }),
];
