// ── Copy ability definitions ──

export type AbilityType = 'none' | 'sword' | 'fire';

export interface AbilityDef {
  name: string;
  color: string;
  icon: string;
  description: string;
}

export const ABILITIES: Record<Exclude<AbilityType, 'none'>, AbilityDef> = {
  sword: {
    name: 'Sword',
    color: '#4a8fd0',
    icon: '⚔️',
    description: 'Slash with a sword',
  },
  fire: {
    name: 'Fire',
    color: '#ff6622',
    icon: '🔥',
    description: 'Shoot fireballs',
  },
};

/** Which ability an enemy gives when swallowed */
export const ENEMY_ABILITY_MAP: Record<string, AbilityType> = {
  waddleDee: 'sword',
  burningLeo: 'fire',
};
