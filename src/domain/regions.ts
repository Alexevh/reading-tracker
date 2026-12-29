export interface Region {
  key: string
  name: string
  books: number
  lore: string
}
export const REGIONS: Region[] = [
  { key: 'forest', name: 'Bosque de las Historias', books: 1, lore: 'Entre los árboles más viejos, cada hoja guarda el comienzo de un cuento.' },
  { key: 'mountains', name: 'Montañas del Conocimiento', books: 3, lore: 'El ascenso es lento, pero desde la cumbre se ve de dónde venís.' },
  { key: 'city', name: 'Ciudad de los Sabios', books: 5, lore: 'En sus tabernas se discute filosofía hasta que se apagan las velas.' },
  { key: 'library', name: 'Biblioteca Antigua', books: 10, lore: 'Nadie recuerda quién la construyó. Los estantes siguen creciendo.' },
  { key: 'realm', name: 'Reino de los Lectores', books: 20, lore: 'Un trono hecho de libros espera a quien los haya leído.' },
]
