import type { BdCondition, BdEffect, BdElement, BdHalf } from './types';

export const ELEMENT_ICON: Record<BdElement, string> = { fire: '🔥', ice: '❄️', air: '🌬️', earth: '🌿', light: '☀️', dark: '🌑' };
export const COND_ICON: Record<BdCondition, string> = {
  wound: '🩸',
  poison: '☠️',
  immobilize: '⛓️',
  disarm: '🚫',
  muddle: '❓',
  strengthen: '💪',
  invisible: '👻',
};
export const COND_TEXT: Record<BdCondition, string> = {
  wound: 'Herida',
  poison: 'Veneno',
  immobilize: 'Inmovilizar',
  disarm: 'Desarmar',
  muddle: 'Aturdir',
  strengthen: 'Fortalecido',
  invisible: 'Invisible',
};
const conds = (l: BdCondition[]) => l.map((c) => `${COND_ICON[c]}${COND_TEXT[c]}`).join(' ');
const dur = (d?: string) => (d === 'persistent' ? ' ♾️' : d === 'round' ? ' ⏳ronda' : '');

export function describeEffect(e: BdEffect): string {
  switch (e.type) {
    case 'move':
      return `👣 Mover ${e.value}${e.jump ? ' saltando' : ''}`;
    case 'attack': {
      const x: string[] = [];
      if (e.range) x.push(`🎯${e.range}`);
      if (e.area) x.push(`área ${e.area.length} casillas`);
      if (e.pierce) x.push(`Perf ${e.pierce}`);
      if (e.push) x.push(`Empujar ${e.push}`);
      if (e.pull) x.push(`Atraer ${e.pull}`);
      if (e.conditions?.length) x.push(conds(e.conditions));
      if (e.targets && e.targets > 1) x.push(`${e.targets} objetivos`);
      if (e.allAdjacent) x.push('a todos los adyacentes');
      if (e.targetMovedThrough) x.push('a los enemigos que saltaste');
      let s = `⚔️ Ataque ${e.value}${x.length ? ' · ' + x.join(', ') : ''}`;
      for (const c of e.consume ?? []) {
        const y: string[] = [];
        if (c.bonus) y.push(`+${c.bonus}`);
        if (c.pierce) y.push(`Perf ${c.pierce}`);
        if (c.push) y.push(`Empujar ${c.push}`);
        if (c.range) y.push(`🎯${c.range}`);
        if (c.conditions?.length) y.push(conds(c.conditions));
        s += ` · ${c.elements.map((el) => ELEMENT_ICON[el]).join('/')}: ${y.join(', ')}`;
      }
      if (e.invisibleBonus) s += ` · +${e.invisibleBonus} si tienes 👻`;
      return s;
    }
    case 'shield':
      return `🛡️ Escudo ${e.value}${dur(e.duration)}`;
    case 'retaliate':
      return `✊ Represalia ${e.value}${e.range ? ` 🎯${e.range}` : ''}${e.conditions?.length ? ' ' + conds(e.conditions) : ''}${dur(e.duration)}`;
    case 'heal':
      return `💧 Curar ${e.value}${e.self ? ' a ti' : e.range ? ` a un aliado 🎯${e.range}` : ''}`;
    case 'force':
      return `${e.push ? `Empujar ${e.push}` : ''}${e.pull ? `Atraer ${e.pull}` : ''}${e.range ? ` 🎯${e.range}` : ''}${e.conditions?.length ? ' ' + conds(e.conditions) : ''}`;
    case 'condition':
      return `${conds(e.conditions)} ${e.target === 'self' ? 'a ti' : e.target === 'allies' ? `a ${e.targets ?? 1} aliado(s) 🎯${e.range ?? 1}` : e.target === 'enemyInRange' ? `a un enemigo 🎯${e.range ?? 1}` : 'a los adyacentes'}`;
    case 'attackBonus':
      return `+${e.value} a tus ataques${dur(e.duration)}`;
    case 'infuse':
      return `Infunde ${e.elements.map((el) => ELEMENT_ICON[el]).join('/')}`;
    case 'nextAttackBonus':
      return `+${e.value} a tu próximo ataque${e.whileInvisible ? ' con 👻' : ''} ♾️`;
    case 'negateNext':
      return `Anula el próximo daño${e.effects ? ' (y sus efectos si es un ataque)' : ''} ♾️`;
    case 'ambush':
      return `Emboscada: el próximo enemigo que entre a 🎯${e.range} sufre ${e.damage} ♾️`;
    case 'attackConditions':
      return `${conds(e.conditions)} en todos tus ataques${dur(e.duration)}`;
    case 'advantage':
      return `Ventaja en tus ataques${dur(e.duration)}`;
    case 'initiativeShift':
      return `Iniciativa ±${e.value}`;
    case 'createElements':
      return `Creas ${e.count} elemento(s) comodín`;
    case 'flipCard':
      return `Volteas al lado A una carta de tu mano o descarte${e.level ? ` (nivel ${e.level})` : ''}`;
    case 'control':
      return `Controla a un enemigo a 🎯${e.range}: 👣 Mover ${e.move}${e.conditions?.length ? ', luego ' + conds(e.conditions) : ''}`;
  }
}

export function describeHalf(h: BdHalf): string {
  const withDur = h.effects.map((e) =>
    (e.type === 'shield' || e.type === 'retaliate' || e.type === 'attackBonus' || e.type === 'attackConditions' || e.type === 'advantage') && !e.duration && h.active ? { ...e, duration: h.active } : e,
  );
  return withDur.map((e) => describeEffect(e as BdEffect)).join(' · ') + (h.lost ? ' ❌ se pierde' : '');
}
