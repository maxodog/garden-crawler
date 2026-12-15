import type { Condition, Effect, Half } from './types';
import { ELEMENT_NAMES } from './game';

export const CONDITION_NAMES: Record<Condition, string> = {
  wound: 'herida',
  poison: 'veneno',
  immobilize: 'inmovilizado',
  disarm: 'desarmado',
  stun: 'aturdido',
  strengthen: 'fortalecido',
};

const CONDITION_VERBS: Record<Condition, string> = {
  wound: 'herida',
  poison: 'envenenar',
  immobilize: 'inmovilizar',
  disarm: 'desarmar',
  stun: 'aturdir',
  strengthen: 'fortalecido',
};

/** Texto en español de un efecto, generado desde los datos para que la carta y la regla nunca difieran. */
export function describeEffect(e: Effect): string {
  switch (e.type) {
    case 'move':
      return `Moverse ${e.value}${e.jump ? ', saltar' : ''}`;
    case 'attack': {
      let t = `Atacar ${e.value}`;
      if (e.targets && e.targets > 1) t += ` a ${e.targets} objetivos`;
      if (e.range && e.range > 1) t += `, alcance ${e.range}`;
      if (e.pierce) t += `, perforar ${e.pierce}`;
      if (e.push) t += `, empujar ${e.push}`;
      for (const c of e.conditions ?? []) t += `, ${CONDITION_VERBS[c]}`;
      if (e.consume) {
        const parts = [
          ...(e.consume.bonus ? [`+${e.consume.bonus}`] : []),
          ...(e.consume.conditions ?? []).map((c) => CONDITION_VERBS[c]),
        ];
        t += `; consume ${ELEMENT_NAMES[e.consume.element]}: ${parts.join(' y ')}`;
      }
      return t;
    }
    case 'shield':
      return `Escudo ${e.value} (esta ronda)`;
    case 'heal':
      return `Curarse ${e.value}`;
    case 'condition':
      return CONDITION_NAMES[e.condition];
    case 'element':
      return `genera ${ELEMENT_NAMES[e.element]}`;
    case 'recover':
      return `Recuperar ${e.value} carta${e.value > 1 ? 's' : ''} perdida${e.value > 1 ? 's' : ''}`;
  }
}

export function describeEffects(effects: Effect[]): string {
  return effects.map(describeEffect).join(', ');
}

export function describeHalf(h: Half): string {
  return describeEffects(h.effects) + (h.lost ? ' (perdida)' : '');
}
