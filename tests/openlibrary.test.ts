import { describe, expect, it } from 'vitest'
import { parseCode, readResponse } from '../src/openlibrary/openlibrary'

describe('código del libro', () => {
  it('acepta ISBN-13, ISBN-10 y enlaces de Open Library', () => {
    expect(parseCode('978-84-204-7183-9')).toEqual({ isbn: '9788420471839' })
    expect(parseCode('ISBN 84-204-7183-6')).toEqual({ isbn: '9788420471839' })
    expect(parseCode('080442957X')).toEqual({ isbn: '9780804429573' })
    expect(parseCode('ol17228124m')).toEqual({ openLibraryId: 'OL17228124M' })
    expect(parseCode('https://openlibrary.org/books/OL17228124M/Cien_años')).toEqual({ openLibraryId: 'OL17228124M' })
  })
  it('rechaza códigos mal copiados', () => {
    for (const bad of ['', '9788420471838', '8420471835', '12345', 'OL27363A', 'Rayuela']) expect(parseCode(bad)).toBeUndefined()
  })
})

describe('respuesta de Open Library', () => {
  const code = { isbn: '9788420471839' }
  it('convierte una edición completa', () => {
    const json = { 'ISBN:9788420471839': {
      key: '/books/OL17228124M', title: 'Cien años de soledad', authors: [{ name: 'Gabriel García Márquez' }], number_of_pages: 609,
      publishers: [{ name: ' Alfaguara' }, { name: 'Real Academia Española' }], publish_date: 'March 2007', subjects: [{ name: 'Fiction' }, { name: 'History' }],
      cover: { large: 'https://covers.openlibrary.org/b/id/1-L.jpg' },
    } }
    expect(readResponse(json, code)).toEqual({
      openLibraryId: 'OL17228124M', isbn: code.isbn, title: 'Cien años de soledad', author: 'Gabriel García Márquez', genre: 'Novela',
      publisher: 'Alfaguara', totalPages: 609, publishedYear: 2007, coverUrl: 'https://covers.openlibrary.org/b/id/1-L.jpg',
    })
  })
  it('tolera datos faltantes y distingue lo no encontrado', () => {
    expect(readResponse({ x: { key: '/books/OL1M', title: 'Solo título', number_of_pages: 0 } }, code)).toMatchObject({ title: 'Solo título', author: '', genre: '', totalPages: undefined })
    expect(readResponse({}, code)).toBeUndefined()
  })
  it('deduce el género por mayoría de temas', () => {
    const genre = (...subjects: string[]) => readResponse({ x: { key: '/books/OL1M', title: 'T', subjects: subjects.map((name) => ({ name })) } }, code)?.genre
    expect(genre('Fiction', 'Novela', 'Epic literature', 'Magic Realism', 'Spanish', 'Fantasy')).toBe('Novela')
    expect(genre('Science fiction', 'Ciencia-ficción', 'Fantasy fiction', 'Fiction', 'Ecology', 'Romans')).toBe('Ciencia ficción')
    expect(genre('Non-Fiction', 'World history', 'History', 'Psychology', 'Science', 'Humans')).toBe('Historia')
    expect(genre('Fiction', 'Fiction, literary', 'Families', 'Fantasy', 'Ireland', 'Friendship')).toBe('Ficción literaria')
    expect(genre('Fiction', 'Latin American fiction', 'Novela', 'Magic Realism', 'Spanish', 'Fantasy')).toBe('Narrativa latinoamericana')
    expect(genre('Thrillers', 'Suspense')).toBe('Thriller')
    expect(genre('Bicycles')).toBe('')
  })
  it('buscando por identificador toma el ISBN de la ficha', () => {
    expect(readResponse({ x: { key: '/books/OL1M', title: 'T', identifiers: { isbn_10: ['8420471836'] } } }, { openLibraryId: 'OL1M' })?.isbn).toBe('9788420471839')
  })
})
