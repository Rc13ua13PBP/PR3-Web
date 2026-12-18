// Демонстраційні дані: каталог книг (у пам'яті, без бази даних).
export const books = [
  { id: 1, title: 'Кобзар', author: 'Тарас Шевченко', year: 1840 },
  { id: 2, title: 'Тигролови', author: 'Іван Багряний', year: 1944 },
  { id: 3, title: 'Місто', author: 'Валер’ян Підмогильний', year: 1928 },
  { id: 4, title: 'Intermezzo', author: 'Михайло Коцюбинський', year: 1908 },
]

export function findBook(id) {
  return books.find((b) => b.id === id)
}
