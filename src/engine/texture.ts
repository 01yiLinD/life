import type { LeanAxis, LifeState, TextureResult } from './types';

const AXIS_META: Record<LeanAxis, { left: string; right: string; leftChar: string; rightChar: string }> = {
  risk: { left: '安稳', right: '冒险', leftChar: 'S', rightChar: 'R' },
  others: { left: '为己', right: '为人', leftChar: 'I', rightChar: 'O' },
  away: { left: '留守', right: '远行', leftChar: 'H', rightChar: 'A' },
  ideal: { left: '务实', right: '理想', leftChar: 'P', rightChar: 'D' },
};

const TEXTURE_NAMES: Record<string, string> = {
  SIHP: '守土安居者',
  SIHD: '故园守灯人',
  SIAP: '稳步远行者',
  SIAD: '独行追光者',
  SOHP: '烟火持家者',
  SOHD: '旧巷温情者',
  SOAP: '负重前行者',
  SOAD: '万里牵挂者',
  RIHP: '小城破局者',
  RIHD: '静水造梦者',
  RIAP: '孤勇闯荡者',
  RIAD: '逆风逐梦者',
  ROHP: '一方托举者',
  ROHD: '暖灯筑梦者',
  ROAP: '开疆立业者',
  ROAD: '理想同行者',
};

export function computeTexture(lean: LifeState['lean']): TextureResult {
  const order: LeanAxis[] = ['risk', 'others', 'away', 'ideal'];
  let code = '';
  const axes = order.map((axis) => {
    const val = lean[axis] ?? 0;
    const pole: 'left' | 'right' = val > 0 ? 'right' : 'left';
    const meta = AXIS_META[axis];
    code += pole === 'right' ? meta.rightChar : meta.leftChar;
    return {
      axis,
      leftLabel: meta.left,
      rightLabel: meta.right,
      value: val,
      pole,
    };
  });

  return {
    code,
    name: TEXTURE_NAMES[code] ?? '行路之人',
    axes,
  };
}
