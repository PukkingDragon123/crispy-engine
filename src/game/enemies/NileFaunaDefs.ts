// The Nile's wild river fauna: fish and crocodiles (ai 'aquatic': Enemies.spawn hands
// each new one to the Nile fauna, NileFauna, which swims, lurks, leaps and bites
// with it). Stage 'nile' only. Every move is a song title (moveTitles): AC/DC,
// Metallica, Queen and Led Zeppelin this time, so the river has its own band.
import type { EnemyDef } from './EnemyDefs';

const fauna = (d: Omit<EnemyDef, 'stage' | 'ai' | 'attacks'> & Partial<Pick<EnemyDef, 'attacks'>>): EnemyDef => ({ attacks: [], ...d, ai: 'aquatic', stage: 'nile' });

export const NILE_FAUNA: Record<string, EnemyDef> = {
  nileTigerfish: fauna({
    id: 'nileTigerfish', name: 'Tigerfish', title: 'Silver Daggers of the Current', rig: 'nile_tigerfish', rigAlpha: 'nile_tigerfish_alpha',
    hp: 34, armor: 4, physRes: 0, magicRes: 0, statusRes: {}, speed: 11, radius: 0.34, height: 0.53,
    contact: 0, bounty: 6, gold: [1, 3], hitKind: 'flesh',
    weakness: 'A fin cuts the surface and a wake streaks in before it leaps: carve aside or jump. Light-boned: one good shot drops it mid-air.',
    firstWave: 2, weight: 2.2, group: [3, 4], moveTitles: { leap: 'Shoot to Thrill' },
    lore: 'The striped killers of the Nile hunt in packs and leap for swallows. The Queen feeds them her traitors, so they have learned to wait under boats.',
  }),
  nilePiranha: fauna({
    id: 'nilePiranha', name: 'Ripper School', title: 'A Hundred Small Mouths', rig: 'nile_piranha', rigAlpha: 'nile_piranha_alpha',
    hp: 8, armor: 0, physRes: 0, magicRes: 0, statusRes: {}, speed: 8, radius: 0.24, height: 0.28,
    contact: 0, bounty: 1, gold: [0, 1], hitKind: 'flesh',
    weakness: 'The school only bites what slows down. Keep your speed up and it falls behind. One shot kills a ripper; a blast kills a dozen.',
    firstWave: 4, weight: 1.3, group: [9, 13], moveTitles: { frenzy: 'Seek & Destroy' },
    lore: 'Nobody knows where Sobek found them. They boil the water when they feed and leave the bones polished enough to sell.',
  }),
  nilePuffer: fauna({
    id: 'nilePuffer', name: 'Fahaka Puffer', title: 'A Grudge Full of Needles', rig: 'nile_puffer', rigAlpha: 'nile_puffer_alpha',
    hp: 46, armor: 6, physRes: 0, magicRes: 0, statusRes: { poison: 0.8 }, speed: 3.5, radius: 0.3, height: 0.29,
    contact: 0, bounty: 7, gold: [1, 3], hitKind: 'flesh',
    weakness: 'It swells for a long breath before the spines fly. Pop it while it puffs and the needles go wild. Poisoned needles: do not stand in the ring.',
    firstWave: 5, weight: 1.4, group: [2, 3], moveTitles: { burst: 'Under Pressure' },
    lore: 'The fahaka bites crocodiles on the nose for fun. Swallowed, it inflates and kills whatever ate it. It is very proud of this.',
  }),
  nileCroc: fauna({
    id: 'nileCroc', name: 'River Lurker', title: 'Two Eyes and a Ridge', rig: 'nile_croc', rigAlpha: 'nile_croc_alpha', variants: ['nile_croc', 'nile_croc_v1'],
    hp: 200, armor: 26, physRes: 0.1, magicRes: 0.05, statusRes: { bleed: 0.2 }, speed: 6.5, radius: 0.62, height: 0.41,
    contact: 6, bounty: 18, gold: [3, 7], hitKind: 'flesh',
    weakness: 'Only its eyes and the ridge of its back show. When the eyes sink and the bubbles rise, it is coming: carve aside, then shoot the open jaws.',
    firstWave: 3, weight: 1.6, group: [1, 2], moveTitles: { lunge: 'The Thing That Should Not Be' },
    lore: 'Sobek\'s children keep the river honest. They lie in the reeds for days and remember every swimmer who ever splashed.',
  }),
  nileCrocRoller: fauna({
    id: 'nileCrocRoller', name: 'Death Roller', title: 'It Takes You Under', rig: 'nile_croc_roller', rigAlpha: 'nile_croc_roller_alpha',
    hp: 330, armor: 34, physRes: 0.12, magicRes: 0.05, statusRes: { bleed: 0.3 }, speed: 7, radius: 0.72, height: 0.48,
    contact: 8, bounty: 30, gold: [5, 10], hitKind: 'flesh',
    weakness: 'If its jaws close on the board it rolls: ride hard against it, pump the board and jump to tear free. Every shot you land in the roll loosens its grip.',
    firstWave: 10, weight: 0.9, group: [1, 1], moveTitles: { roll: 'Rock and Roll' },
    lore: 'An old bull with a Queen\'s arrow still in its neck. It has drowned more of her soldiers than the flood of the third dynasty.',
  }),
  crocNest: fauna({
    id: 'crocNest', name: 'Croc Nest', title: 'Something Is Hatching', rig: 'nile_crocnest', rigAlpha: 'nile_crocnest',
    hp: 150, armor: 6, physRes: 0, magicRes: 0, statusRes: { burn: -0.5 }, speed: 0, radius: 0.95, height: 0.5,
    contact: 0, bounty: 14, gold: [2, 6], hitKind: 'sand',
    weakness: 'It keeps hatching until it is broken. Burn it, blast it, or shoot the eggs before they crack.',
    firstWave: 7, weight: 0.9, group: [1, 1], moveTitles: { hatch: 'Problem Child' },
    lore: 'A mound of mud and rotten papyrus, warm as bread. The mother is never far, and the children are hungry from the first minute.',
  }),
  nileHatchling: fauna({
    id: 'nileHatchling', name: 'Croc Hatchling', title: 'Small, Fast, Teeth Anyway', rig: 'nile_hatchling', rigAlpha: 'nile_hatchling',
    hp: 10, armor: 0, physRes: 0, magicRes: 0, statusRes: {}, speed: 7.5, radius: 0.22, height: 0.07,
    contact: 0, bounty: 1, gold: [0, 1], hitKind: 'flesh',
    weakness: 'One shot each. They nip at the board and hop at your ankles: keep moving and sweep them.',
    firstWave: 99, weight: 0, group: [1, 1], moveTitles: { nip: 'Problem Child' },
    lore: 'Born angry. The egg tooth is still on the snout and it is already trying to bite you with it.',
  }),
  nileWarCroc: fauna({
    id: 'nileWarCroc', name: 'War Croc', title: 'Bronze, Teeth and a Rider', rig: 'nile_war_croc', rigAlpha: 'nile_war_croc_alpha',
    hp: 860, armor: 52, physRes: 0.15, magicRes: 0.1, statusRes: { bleed: 0.4 }, speed: 6, radius: 0.9, height: 0.87,
    contact: 10, bounty: 60, gold: [10, 20], hitKind: 'armor', frontGuard: 0.55,
    weakness: 'Bronze barding turns shots from the front. The flanks and tail are bare. Kill the rider and it goes berserk; kill it and the rider fights on foot.',
    firstWave: 15, weight: 0.6, group: [1, 1], moveTitles: { charge: 'War Machine', sweep: 'Achilles Last Stand' },
    lore: 'Raised in the temple pools of Kom Ombo and broken to the saddle by Cleopatra\'s jackals. It walks into battle and swims out of it.',
  }),
  nilePerch: fauna({
    id: 'nilePerch', name: 'Nile Perch Giant', title: 'Old Lates, Breaker of Boards', rig: 'nile_perch', rigAlpha: 'nile_perch_alpha',
    hp: 480, armor: 30, physRes: 0.1, magicRes: 0.05, statusRes: {}, speed: 9, radius: 0.95, height: 1.27,
    contact: 0, bounty: 34, gold: [6, 12], hitKind: 'flesh',
    weakness: 'A bow wave swells and runs at you before it rams: carve out of its lane or jump it. It turns slowly after a miss.',
    firstWave: 9, weight: 0.8, group: [1, 1], moveTitles: { ram: 'Battery' },
    lore: 'Two hundred kilos of patience with a spear in its back from the old king\'s fishermen. It still hates boats. It hates boards more.',
  }),
  nileCatfish: fauna({
    id: 'nileCatfish', name: 'Thunder Catfish', title: 'The River Bites Back', rig: 'nile_catfish', rigAlpha: 'nile_catfish_alpha',
    hp: 170, armor: 12, physRes: 0.05, magicRes: 0.2, statusRes: { stun: 0.6 } as EnemyDef['statusRes'], speed: 4.5, radius: 0.48, height: 0.46,
    contact: 0, bounty: 16, gold: [3, 7], hitKind: 'flesh',
    weakness: 'When the water around it crackles, a ring of current runs out across the surface: be in the air when it passes. It is spent for a moment after.',
    firstWave: 11, weight: 0.8, group: [1, 1], moveTitles: { shock: 'Live Wire' },
    lore: 'The old priests drew it on tomb walls to cure headaches. It cures everything, briefly, at four hundred volts.',
  }),
};

/** every fauna id (for the Nile wave table and the dev lineup) */
export const NILE_FAUNA_IDS = Object.keys(NILE_FAUNA);
