export const memories = [
  {
    id: 'mamak',
    title: '2AM Mamak Rain',
    place: 'Kuala Lumpur',
    caption:
      '“Last round, lah.” Then the rain came down harder, and somehow we had another two hours of stories.',
  },
  {
    id: 'penang',
    title: 'Penang Peranakan Dusk',
    place: 'George Town',
    caption: 'The lanterns came on, one by one. We took the long way home just to watch the colours change.',
  },
  {
    id: 'skyline',
    title: 'KL Skyline Songket Twilight',
    place: 'Kuala Lumpur',
    caption:
      'For five minutes, even the jam felt worth it. The whole sky turned purple and Mak sent the same photo twice.',
  },
  {
    id: 'sekinchan',
    title: 'Sekinchan Golden Breeze',
    place: 'Sekinchan',
    caption:
      'We tied our wishes to a branch, then raced our bicycles all the way to the bend in the paddy fields.',
  },
  {
    id: 'pasar',
    title: 'Pasar Malam Midnight Sizzle',
    place: 'Pasar Malam',
    caption:
      'One burger special, extra sauce. We split it at the kerb, with just enough change left for apam balik.',
  },
]
export const levels = [
  { name: 'Chill', cols: 4, rows: 3 },
  { name: 'Classic', cols: 6, rows: 4 },
  { name: 'Master', cols: 8, rows: 6 },
]
export const artwork = (index: number) => '/puzzles/' + memories[index].id + '.webp'
export const twoDigits = (n: number) => String(n).padStart(2, '0')
export const clock = (seconds: number) => twoDigits(Math.floor(seconds / 60)) + ':' + twoDigits(seconds % 60)
