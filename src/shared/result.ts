export const formatClock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Texte du commentaire publié par l'app au nom du joueur. */
export const resultComment = (input: {
  username: string;
  label: string;
  rotations: number;
  seconds: number;
  par: number;
  streak: number;
}): string => {
  const plural = input.rotations === 1 ? '' : 's';
  const perfect = input.rotations === input.par ? ' Perfect route!' : '';
  const streak = input.streak >= 2 ? ` ${input.streak}-day streak.` : '';
  return `u/${input.username} powered **${input.label}** in **${input.rotations} rotation${plural}** (${formatClock(input.seconds)}).${perfect}${streak} ✦`;
};
