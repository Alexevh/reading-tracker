export interface Level {
  level: number
  name: string
  xp: number
  reward: string
  message: string
}

/**
 * Calibrado para un año: con el mínimo diario se llega a los últimos niveles cerca de diciembre,
 * y un lector muy activo al nivel 10 en la segunda mitad.
 */
export const LEVELS: Level[] = [
  { level: 1, name: 'Aprendiz', xp: 0, reward: 'Túnica de lino y primer libro', message: 'La puerta de la biblioteca se abre.' },
  { level: 2, name: 'Lector novato', xp: 350, reward: 'Marco de bronce', message: 'Las primeras páginas ya quedaron atrás.' },
  { level: 3, name: 'Explorador', xp: 1000, reward: 'Capa de viaje y farol', message: 'Hay caminos que solo se recorren leyendo.' },
  { level: 4, name: 'Estudiante', xp: 2000, reward: 'Marco de cobre', message: 'El hábito empieza a tener raíces.' },
  { level: 5, name: 'Erudito', xp: 3400, reward: 'Toga, pluma y libros', message: 'Los estantes ya te conocen por tu nombre.' },
  { level: 6, name: 'Sabio', xp: 5200, reward: 'Capa ornamentada y biblioteca personal', message: 'Lo leído empieza a conversar entre sí.' },
  { level: 7, name: 'Maestro', xp: 7400, reward: 'Marco de plata', message: 'Otros te preguntan por dónde empezar.' },
  { level: 8, name: 'Guardián de la Biblioteca', xp: 10000, reward: 'Vestimenta de guardián y báculo', message: 'Las llaves de la biblioteca son tuyas.' },
  { level: 9, name: 'Archimago del Conocimiento', xp: 13000, reward: 'Marco de oro antiguo', message: 'El saber de siglos responde a tu voz.' },
  { level: 10, name: 'Gran Bibliotecario', xp: 16500, reward: 'Aura de la Gran Biblioteca', message: 'Toda historia encuentra su lugar en tus manos.' },
]

export function levelFor(xp: number) {
  const current = [...LEVELS].reverse().find((l) => xp >= l.xp) ?? LEVELS[0]!
  const next = LEVELS[current.level]
  const span = next ? next.xp - current.xp : 1
  return {
    current,
    next,
    percent: next ? Math.floor(((xp - current.xp) / span) * 100) : 100,
    missing: next ? next.xp - xp : 0,
  }
}

/** Etapa visual del avatar, 1 a 5. */
export const avatarStage = (level: number) => (level >= 8 ? 5 : level >= 6 ? 4 : level >= 5 ? 3 : level >= 3 ? 2 : 1)
export const AVATAR_STAGES = [
  { stage: 1, name: 'Aprendiz', from: 1 },
  { stage: 2, name: 'Explorador', from: 3 },
  { stage: 3, name: 'Erudito', from: 5 },
  { stage: 4, name: 'Sabio', from: 6 },
  { stage: 5, name: 'Guardián', from: 8 },
]
