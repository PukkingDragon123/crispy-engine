// BRANCHING ROUTES: when a day's last bounty falls, the trail forks. Pinch scouts three of the five
// roads and the hunter picks the one the next day rides: each shows what it pays and what it costs on
// the staged choice (cine/Stage, the 'items' presenter: the road's own thing on the sand, its reward
// and its risk in floating 3D text). A road holds for the next day only; run/Replay applies it and
// lifts it at the next fork.
//
//   THE JUNGLE        an alpha nest       souls +25%, a gold chest at the day's end   an alpha every wave
//   LET IT BE         a god's shrine      full heal and a card                         gold -30%
//   CHEAP THRILLS     the night bazaar    the bazaar 30% off                           bigger hordes
//   STRANGE BREW      the strange road    a rare event rides the next day             nobody knows
//   HIGHWAY TO HELL   the dark road       souls and gold x1.4                          foes +20% health and bite
// (the titles stay short: the labels stand side by side over the things on the sand)
import type { StageSpec } from '../cine/Stage';
import type { StatId } from '../combat/Stats';
import type { RunPart } from './Omens';
import { rnd } from '../../engine/math/rand';

export type RouteId = 'nest' | 'shrine' | 'bazaar' | 'strange' | 'dark';

export interface RouteDef {
  id: RouteId;
  /** a song for the road (the label over its thing on the sand) */
  title: string;
  /** what stands on the sand for it (a model key) */
  prop: string;
  /** what it pays and what it costs, a few words each (the badge's hover, the ledger) */
  reward: string;
  risk: string;
  /** the same as two- or three-word tags (the fork's labels) */
  tag: string;
  cost: string;
  accent: string;
  mods?: [StatId, 'flat' | 'pct', number][];
  run?: RunPart;
}

const SHRINE_GODS = ['anubis', 'bastet', 'horus', 'ra', 'sekhmet', 'serket', 'thoth'];

export const ROUTES: RouteDef[] = [
  { id: 'nest', title: 'The Jungle', prop: 'skull_giant', tag: 'Souls, gold chest', cost: 'more alphas', reward: 'souls +25%, gold chest at day end', risk: 'an alpha every wave', accent: '#ff8a4a', mods: [['bountyGain', 'pct', 0.25]], run: { alphaEvery: true } },
  { id: 'shrine', title: 'Let It Be', prop: 'statue_horus', tag: 'Heal and card', cost: 'less gold', reward: 'full heal and a card', risk: 'gold -30%', accent: '#ffd36b', mods: [['goldGain', 'pct', -0.3]] },
  { id: 'bazaar', title: 'Cheap Thrills', prop: 'lantern', tag: 'Bazaar 30% off', cost: 'bigger hordes', reward: 'the bazaar 30% off', risk: 'bigger hordes', accent: '#9dff3a', run: { shop: 0.7, count: 1.15 } },
  { id: 'strange', title: 'Strange Brew', prop: 'divine_charm', tag: 'A rare day', cost: 'nobody knows', reward: 'something rare rides tomorrow', risk: 'nobody knows', accent: '#c77df0' },
  { id: 'dark', title: 'Highway to Hell', prop: 'skull_cow', tag: 'Loot x1.4', cost: 'tougher foes', reward: 'souls and gold x1.4', risk: 'foes +20% health and bite', accent: '#ff5a4a', mods: [['bountyGain', 'pct', 0.4], ['goldGain', 'pct', 0.4]], run: { hp: 1.2, dmg: 1.2 } },
];
export const routeById = (id: string | null | undefined) => ROUTES.find((r) => r.id === id) ?? null;

/** three roads for the fork (a shrine to one of the gods, its statue on the sand) */
export function dealRoutes(r: () => number = () => rnd.next()): RouteDef[] {
  const pool = ROUTES.slice();
  const out: RouteDef[] = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  return out.map((d) => (d.id === 'shrine' ? { ...d, prop: 'statue_' + SHRINE_GODS[Math.floor(r() * SHRINE_GODS.length)] } : d));
}

/** the fork as a staged scene: Pinch scouted the roads, their things lie on the sand */
export function forkStage(): StageSpec {
  return {
    dist: 4.8,
    actors: [{ rig: 'pinch', at: [0, -0.15], voice: 'pinch' }],
    props: [{ key: 'rock_1', at: [-2.6, -1.3] }, { key: 'dry_bush_1', at: [2.7, -1.2] }],
    presenter: 'items',
    lines: [{ text: '*click click click*  (three roads, partner!)' }, { who: 'sundown', text: 'Tomorrow rides one of them.' }],
    replies: [{ text: '*click!*' }, { text: '*click click!*' }, { text: '*clack!*' }],
  };
}
