export const TYPES = ['Alpha', 'Beta', 'Gamma', 'Delta'] as const;

export type Row = {
  id: number;
  name: string;
  type: (typeof TYPES)[number];
  amount: number;
  date: string;
  owner: string;
  status: 'open' | 'closed' | 'pending';
  score: number;
};

const OWNERS = ['Ana', 'Ben', 'Chen', 'Dara', 'Eli', 'Fay', 'Gus'];
const STATUSES = ['open', 'closed', 'pending'] as const;

export const rowsFor = (seed: number, count: number): Array<Row> =>
  Array.from({ length: count }, (_, index) => ({
    id: index,
    name: `Row ${seed}-${index}`,
    type: TYPES[(seed + index) % TYPES.length],
    amount: ((seed * 31 + index * 17) % 1000) + 0.5,
    date: `2026-${String((index % 12) + 1).padStart(2, '0')}-${String((index % 28) + 1).padStart(2, '0')}`,
    owner: OWNERS[(seed * 3 + index) % OWNERS.length],
    status: STATUSES[(seed + index * 7) % STATUSES.length],
    score: (seed * 13 + index * 29) % 101,
  }));
