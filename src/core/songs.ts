const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const parse = (s: string) =>
  s
    .trim()
    .split(/\s+/)
    .map((t) => {
      const m = /^([A-G])(#?)(\d)$/.exec(t)!;
      return 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] ? 1 : 0);
    });

export interface Song {
  id: string;
  title: string;
  author: string;
  notes: number[];
}

// Только мелодии в общественном достоянии.
export const SONGS: Song[] = [
  {
    id: 'ode',
    title: 'Ода к радости',
    author: 'Л. ван Бетховен',
    notes: parse('E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4 D4 D4 E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 D4 C4 C4'),
  },
  {
    id: 'twinkle',
    title: 'Маленькая звездочка',
    author: 'Народная мелодия',
    notes: parse('C4 C4 G4 G4 A4 A4 G4 F4 F4 E4 E4 D4 D4 C4 G4 G4 F4 F4 E4 E4 D4 G4 G4 F4 F4 E4 E4 D4 C4 C4 G4 G4 A4 A4 G4 F4 F4 E4 E4 D4 D4 C4'),
  },
  {
    id: 'birthday',
    title: 'С днем рождения',
    author: 'М. и П. Хилл',
    notes: parse('G3 G3 A3 G3 C4 B3 G3 G3 A3 G3 D4 C4 G3 G3 G4 E4 C4 B3 A3 F4 F4 E4 C4 D4 C4'),
  },
  {
    id: 'korobeiniki',
    title: 'Коробейники',
    author: 'Народная песня',
    notes: parse('E4 B3 C4 D4 C4 B3 A3 A3 C4 E4 D4 C4 B3 C4 D4 E4 C4 A3 A3 D4 F4 A4 G4 F4 E4 C4 E4 D4 C4 B3 B3 C4 D4 E4 C4 A3 A3'),
  },
  {
    id: 'elise',
    title: 'К Элизе',
    author: 'Л. ван Бетховен',
    notes: parse('E5 D#5 E5 D#5 E5 B4 D5 C5 A4 C4 E4 A4 B4 E4 G#4 B4 C5 E4 E5 D#5 E5 D#5 E5 B4 D5 C5 A4 C4 E4 A4 B4 E4 C5 B4 A4'),
  },
  {
    id: 'greensleeves',
    title: 'Зеленые рукава',
    author: 'Английская народная',
    notes: parse('A3 C4 D4 E4 F4 E4 D4 B3 G3 A3 B3 C4 A3 A3 G#3 A3 B3 G#3 E3 A3 C4 D4 E4 F4 E4 D4 B3 G3 A3 B3 C4 B3 A3 G#3 F#3 G#3 A3 A3'),
  },  {
    id: 'frere',
    title: 'Братец Яков',
    author: 'Французская народная',
    notes: parse('C4 D4 E4 C4 C4 D4 E4 C4 E4 F4 G4 E4 F4 G4 G4 A4 G4 F4 E4 C4 G4 A4 G4 F4 E4 C4 C4 G3 C4 C4 G3 C4'),
  },
  {
    id: 'jingle',
    title: 'Джингл беллс',
    author: 'Дж. Пьерпонт',
    notes: parse('E4 E4 E4 E4 E4 E4 E4 G4 C4 D4 E4 F4 F4 F4 F4 F4 E4 E4 E4 E4 E4 D4 D4 E4 D4 G4 E4 E4 E4 E4 E4 E4 E4 G4 C4 D4 E4 F4 F4 F4 F4 F4 E4 E4 E4 E4 G4 G4 F4 D4 C4'),
  },
  {
    id: 'silent',
    title: 'Тихая ночь',
    author: 'Ф. Грубер',
    notes: parse('D4 E4 D4 B3 D4 E4 D4 B3 A4 A4 F#4 G4 G4 D4 E4 E4 G4 F#4 E4 D4 E4 D4 B3 E4 E4 G4 F#4 E4 D4 E4 D4 B3 A4 A4 C5 A4 F#4 G4 B4 G4 D4 B3 D4 C4 A3 G3'),
  },
  {
    id: 'sakura',
    title: 'Сакура',
    author: 'Японская народная',
    notes: parse('A4 A4 B4 A4 A4 B4 A4 B4 C5 B4 A4 B4 A4 F4 E4 C4 E4 F4 E4 E4 C4 B3 A4 B4 C5 B4 A4 B4 A4 F4 E4 C4 E4 F4 E4 E4 C4 B3 A4 A4 B4 A4 A4 B4 E4 F4 B4 A4 F4 E4'),
  },
  {
    id: 'swan',
    title: 'Лебединое озеро',
    author: 'П. И. Чайковский',
    notes: parse('E4 A3 B3 C4 D4 E4 C4 E4 C4 E4 A3 C4 A3 F3 C4 A3 D4 C4 B3 E4 A3 B3 C4 D4 E4 C4 E4 C4 E4 A3 C4 A3 F3 C4 A3 A3'),
  },
  {
    id: 'grace',
    title: 'О, благодать',
    author: 'Американский гимн',
    notes: parse('D4 G4 B4 G4 B4 A4 G4 E4 D4 D4 G4 B4 G4 B4 A4 D5 B4 D5 B4 D5 B4 G4 D4 E4 G4 G4 E4 D4 D4 G4 B4 G4 B4 A4 G4'),
  },
  {
    id: 'brahms',
    title: 'Колыбельная',
    author: 'И. Брамс',
    notes: parse('E4 E4 G4 E4 E4 G4 E4 G4 C5 B4 A4 A4 G4 D4 E4 F4 D4 D4 E4 F4 D4 F4 B4 A4 G4 B4 C5 C4 C4 C5 A4 F4 G4 E4 C4 F4 G4 A4 G4 C4 C4 C5 A4 F4 G4 E4 C4 F4 E4 D4 C4'),
  },
  {
    id: 'mountain',
    title: 'В пещере горного короля',
    author: 'Э. Григ',
    notes: parse('B3 C#4 D4 E4 F#4 D4 F#4 F4 C#4 F4 E4 C4 E4 B3 C#4 D4 E4 F#4 D4 F#4 B4 A4 F#4 D4 F#4 A4'),
  },
  {
    id: 'minuet',
    title: 'Менуэт соль мажор',
    author: 'К. Петцольд',
    notes: parse('D4 G3 A3 B3 C4 D4 G3 G3 E4 C4 D4 E4 F#4 G4 G3 G3 C4 D4 C4 B3 A3 B3 C4 B3 A3 G3 F#3 G3 A3 B3 G3 A3'),
  },
  {
    id: 'auld',
    title: 'Старая дружба',
    author: 'Шотландская народная',
    notes: parse('C4 F4 F4 F4 A4 G4 F4 G4 A4 F4 F4 A4 C5 D5 D5 C5 A4 A4 F4 G4 F4 G4 A4 F4 D4 D4 C4 F4 D5 C5 A4 A4 F4 G4 F4 G4 D5 C5 A4 A4 C5 D5 D5 C5 A4 A4 F4 G4 F4 G4 A4 F4 D4 D4 C4 F4'),
  },
  {
    id: 'serenade',
    title: 'Маленькая ночная серенада',
    author: 'В. А. Моцарт',
    notes: parse('G4 D4 G4 D4 G4 D4 G4 B4 D5 C5 A4 C5 A4 C5 A4 F#4 A4 D4'),
  },
  {
    id: 'cucaracha',
    title: 'Кукарача',
    author: 'Мексиканская народная',
    notes: parse('G3 G3 G3 C4 E4 G3 G3 G3 C4 E4 C4 C4 B3 B3 A3 A3 G3 G3 G3 G3 B3 D4 G3 G3 G3 B3 D4 G4 A4 G4 F4 E4 D4 C4'),
  },
];

export class SongGuide {
  index = 0;
  constructor(readonly song: Song) {}

  get expected(): number | null {
    return this.song.notes[this.index] ?? null;
  }

  get upcoming(): number | null {
    return this.song.notes[this.index + 1] ?? null;
  }

  get done() {
    return this.index >= this.song.notes.length;
  }

  // Высота сравнивается без учета транспозиции инструмента: важна струна, а не октава звука.
  hit(midi: number): boolean {
    if (this.done || Math.round(midi) !== this.expected) return false;
    this.index++;
    return true;
  }
}
