// Examples from the existing Clauthor catalog, not a live publication list.
export type Reference = { id: string; label: string; images: string[]; subtitle: string };
export const references: Reference[] = [
  { id: 'pet', label: 'Pets', images: ['https://clauthor.com/images/pets/pet-rena-neve-gato.jpg','https://clauthor.com/images/pets/pet-bengalas-neve-cachorro.jpg'], subtitle: 'Serve tanto para gatos como para cachorros.' },
  { id: 'bebe', label: 'Bebê', images: ['https://clauthor.com/images/christmas/natal-bebe-negro-meu-primeiro-natal.jpg'], subtitle: 'Meu primeiro Natal' },
  { id: 'produto', label: 'Produtos', images: ['https://clauthor.com/images/christmas/natal-produto-globo-cristal-neve.jpg'], subtitle: 'Seu produto em cenários de Natal' },
  { id: 'familia', label: 'Casal', images: [], subtitle: 'Catálogo a sincronizar' },
];
