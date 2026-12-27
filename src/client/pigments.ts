/** One pigment and one feather marking for each place in the joining order, so nobody is known by color alone. */
const PIGMENTS = [
  { color: '#86a8ff', marking: 'M12 9q5 1 9 5M11 14q5 1 9 5M10 19q4 1 8 4' }, // Lapis
  { color: '#4fc3a1', marking: 'M14 8a2.2 2.2 0 1 0 .1 0M18 13a2.2 2.2 0 1 0 .1 0M14 17a2.2 2.2 0 1 0 .1 0' }, // Verdigris
  { color: '#ff7a55', marking: 'M9 11l5 1 1-5M11 17l6 1 1-6M14 22l6 0 1-6' }, // Vermilion
  { color: '#f0bd3f', marking: 'M15 13a4.4 4.4 0 1 0 .1 0M15 16a1.4 1.4 0 1 0 .1 0' }, // Orpiment
  { color: '#f082a8', marking: 'M9 14L20 8M10 18L23 11M13 22L24 16' }, // Madder
  { color: '#c39bee', marking: 'M12 6Q21 12 21 24' }, // Orchil
  { color: '#62cfe6', marking: 'M9 13h7M11 18h9M14 23h9' }, // Azurite
  { color: '#a9d65a', marking: 'M13 9v6M18 12v7M22 16v7' }, // Malachite
  { color: '#cf9c70', marking: 'M10 12l4-3 3 5 4-3 2 6' }, // Umber
  { color: '#e3e7ee', marking: 'M13 12l7 8M20 12l-6 8' }, // Lead white
  { color: '#ffb59a', marking: 'M10 10Q18 8 21 17Q15 20 13 14' }, // Realgar
  { color: '#9aa5b5', marking: 'M15 11l4 5-4 5-4-5z' }, // Ash
];

export const pigmentOf = (author: { pigment: number }) => PIGMENTS[author.pigment % PIGMENTS.length]!;
