/** Lowercase without Vietnamese accents, so "ca phe" finds "Cà phê". */
export const searchable = (text) =>
  text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
