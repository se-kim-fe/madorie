import { describe, expect, it } from 'vitest';
import { parseProject, serializeProject } from './storage';
import type { Plan } from '../model/types';

const plan: Plan = {
  rooms: [{ id: 'r1', name: '洋室', kind: 'room', points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }] }],
  openings: [{ id: 'o1', kind: 'door', x: 5, y: 0, length: 80, rot: 0 }],
  furniture: [{ id: 'f1', icon: 'sofa', name: 'ソファ', w: 180, d: 85, x: 0, y: 0, rot: 90, color: '#a0b0c0' }],
  underlay: { src: 'data:image/png;base64,AAAA', pxW: 100, pxH: 80, x: 0, y: 0, cmPerPx: 2, opacity: 0.5, visible: true },
};

describe('storage', () => {
  it('往復できる', () => {
    const p = parseProject(serializeProject({ plan, custom: [] }));
    expect(p.plan).toEqual(plan);
    expect(p.custom).toEqual([]);
  });
  it('JSON でなければ例外', () => {
    expect(() => parseProject('{oops')).toThrow();
  });
  it('data:image 以外の下絵は拒否', () => {
    const bad = { ...plan, underlay: { ...plan.underlay!, src: 'javascript:alert(1)' } };
    expect(() => parseProject(serializeProject({ plan: bad, custom: [] }))).toThrow();
  });
  it('svg の data URL も拒否', () => {
    const bad = { ...plan, underlay: { ...plan.underlay!, src: 'data:image/svg+xml;base64,AAAA' } };
    expect(() => parseProject(serializeProject({ plan: bad, custom: [] }))).toThrow();
  });
  it('不正な回転は拒否', () => {
    const bad = { ...plan, furniture: [{ ...plan.furniture[0], rot: 45 }] };
    expect(() => parseProject(JSON.stringify({ version: 1, plan: bad, custom: [] }))).toThrow();
  });
  it('不正な色は拒否', () => {
    const bad = { ...plan, furniture: [{ ...plan.furniture[0], color: 'red;x' }] };
    expect(() => parseProject(JSON.stringify({ version: 1, plan: bad, custom: [] }))).toThrow();
  });
  it('負の寸法は拒否', () => {
    const bad = { ...plan, furniture: [{ ...plan.furniture[0], w: -1 }] };
    expect(() => parseProject(JSON.stringify({ version: 1, plan: bad, custom: [] }))).toThrow();
  });
  it('余計なプロパティは落とす', () => {
    const extra = { ...plan, furniture: [{ ...plan.furniture[0], onclick: 'x' }] };
    const p = parseProject(JSON.stringify({ version: 1, plan: extra, custom: [] }));
    expect(Object.keys(p.plan.furniture[0])).not.toContain('onclick');
  });
  it('カスタム家具も検証して読む', () => {
    const p = parseProject(JSON.stringify({ version: 1, plan, custom: [{ id: 'c1', name: '机', category: 'カスタム', icon: 'desk', w: 120, d: 60, color: '#ffffff' }] }));
    expect(p.custom[0].name).toBe('机');
  });
});

describe('icon', () => {
  it('未知のアイコンは plain になる', () => {
    const odd = { ...plan, furniture: [{ ...plan.furniture[0], icon: '<script>' }] };
    const p = parseProject(JSON.stringify({ version: 1, plan: odd, custom: [] }));
    expect(p.plan.furniture[0].icon).toBe('plain');
  });
});
