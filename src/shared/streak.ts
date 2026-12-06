export type Streak = { last: string; current: number; best: number };

export const NO_STREAK: Streak = { last: '', current: 0, best: 0 };

/** Veille d'un jour au format AAAA-MM-JJ (UTC). */
export const previousDay = (day: string): string => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) - 1))
    .toISOString()
    .slice(0, 10);
};

/** Série affichée aujourd'hui : elle reste vivante jusqu'à la fin de la journée suivante. */
export const activeStreak = (streak: Streak, today: string): Streak =>
  streak.last === today || streak.last === previousDay(today)
    ? streak
    : { ...streak, current: 0 };

/** Série après une résolution aujourd'hui (une seule fois par jour). */
export const bumpStreak = (streak: Streak, today: string): Streak => {
  if (streak.last === today) return streak;
  const current = streak.last === previousDay(today) ? streak.current + 1 : 1;
  return { last: today, current, best: Math.max(streak.best, current) };
};

/** Lit une série enregistrée sans rien supposer du contenu. */
export const parseStreak = (raw: string | undefined): Streak => {
  if (!raw) return NO_STREAK;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value === 'object' && value !== null) {
      const { last, current, best } = value as Record<string, unknown>;
      if (
        typeof last === 'string' &&
        typeof current === 'number' &&
        typeof best === 'number'
      ) {
        return { last, current, best };
      }
    }
  } catch {
    // contenu illisible : on repart de zéro
  }
  return NO_STREAK;
};
