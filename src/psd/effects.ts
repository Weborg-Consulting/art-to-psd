// The 'lfx2' block: Photoshop layer effects. Only a drop shadow is written,
// switched off, because the layer's pixels already show the shadow; turning it
// on after retyping the text brings the shadow back. Pure: values in, bytes out.

import { ByteWriter, concatBytes } from '../core/writer'
import { versionedDescriptor, type Descriptor, type DescriptorValue } from './descriptor'

export interface DropShadow {
  color: { r: number; g: number; b: number }
  /** 0..1 */
  opacity: number
  /** Light angle in degrees, as Photoshop shows it: the shadow falls the other way. */
  angle: number
  /** Distance in pixels. */
  distance: number
}

const px = (value: number): DescriptorValue => ({ type: 'UntF', unit: '#Pxl', value })
const percent = (value: number): DescriptorValue => ({ type: 'UntF', unit: '#Prc', value })

function rgb(c: DropShadow['color']): DescriptorValue {
  return {
    type: 'Objc',
    descriptor: {
      classId: 'RGBC',
      items: [
        ['Rd  ', { type: 'doub', value: c.r }],
        ['Grn ', { type: 'doub', value: c.g }],
        ['Bl  ', { type: 'doub', value: c.b }],
      ],
    },
  }
}

/** Photoshop's default "Linear" contour: a straight line from (0,0) to (255,255). */
const LINEAR_CONTOUR: DescriptorValue = {
  type: 'Objc',
  descriptor: {
    classId: 'ShpC',
    items: [
      ['Nm  ', { type: 'TEXT', value: 'Linear' }],
      [
        'Crv ',
        {
          type: 'VlLs',
          items: [0, 255].map((v) => ({
            type: 'Objc',
            descriptor: {
              classId: 'CrPt',
              items: [
                ['Hrzn', { type: 'doub', value: v }],
                ['Vrtc', { type: 'doub', value: v }],
              ],
            },
          })),
        },
      ],
    ],
  },
}

/** A hard-edged drop shadow, as ArtStudio draws it, switched off. */
export function dropShadowDescriptor(s: DropShadow): Descriptor {
  return {
    classId: 'DrSh',
    items: [
      ['enab', { type: 'bool', value: false }],
      ['present', { type: 'bool', value: true }],
      ['showInDialog', { type: 'bool', value: true }],
      ['Md  ', { type: 'enum', enumType: 'BlnM', value: 'Nrml' }],
      ['Clr ', rgb(s.color)],
      ['Opct', percent(s.opacity * 100)],
      ['uglg', { type: 'bool', value: false }],
      ['lagl', { type: 'UntF', unit: '#Ang', value: s.angle }],
      ['Dstn', px(s.distance)],
      ['Ckmt', px(0)],
      ['blur', px(0)],
      ['Nose', percent(0)],
      ['AntA', { type: 'bool', value: false }],
      ['TrnS', LINEAR_CONTOUR],
      ['layerConceals', { type: 'bool', value: true }],
    ],
  }
}

/** The complete 'lfx2' block holding one switched-off drop shadow. */
export function effectsBlock(s: DropShadow): Uint8Array {
  const body = concatBytes([
    new ByteWriter(4).u32(0).done(),
    versionedDescriptor({
      classId: 'null',
      items: [
        ['Scl ', percent(100)],
        ['masterFXSwitch', { type: 'bool', value: true }],
        ['DrSh', { type: 'Objc', descriptor: dropShadowDescriptor(s) }],
      ],
    }),
  ])
  const padding = (4 - (body.length % 4)) % 4
  return new ByteWriter(12 + body.length + padding)
    .ascii('8BIM')
    .ascii('lfx2')
    .u32(body.length + padding)
    .raw(body)
    .zeros(padding)
    .done()
}
