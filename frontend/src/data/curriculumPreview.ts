export interface CurriculumSampleWord {
  germanWord: string;
  article: 'der' | 'die' | 'das' | null;
  pluralForm: string | null;
  verbForms: string | null;
  partOfSpeech: string;
  englishMeaning: string;
}

export interface CurriculumChapterPreview {
  chapterNumber: number;
  sublevel: 'A1.1' | 'A1.2';
  title: string;
  totalWords: number;
  derCount: number;
  dieCount: number;
  dasCount: number;
  verbCount: number;
  samples: CurriculumSampleWord[];
}

export const CURRICULUM_CHAPTERS: ReadonlyArray<CurriculumChapterPreview> = [
  {
    "chapterNumber": 1,
    "sublevel": "A1.1",
    "title": "Guten Tag!",
    "totalWords": 197,
    "derCount": 13,
    "dieCount": 22,
    "dasCount": 17,
    "verbCount": 30,
    "samples": [
      {
        "germanWord": "Kindergarten",
        "article": "der",
        "pluralForm": "¨-",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "kindergarten"
      },
      {
        "germanWord": "Autobahn",
        "article": "die",
        "pluralForm": "-en",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "highway"
      },
      {
        "germanWord": "Butterbrot",
        "article": "das",
        "pluralForm": "-e",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "sandwich"
      },
      {
        "germanWord": "zuordnen",
        "article": null,
        "pluralForm": null,
        "verbForms": null,
        "partOfSpeech": "VERB",
        "englishMeaning": "to assign, to match"
      }
    ]
  },
  {
    "chapterNumber": 2,
    "sublevel": "A1.1",
    "title": "Freunde, Kollegen und ich",
    "totalWords": 244,
    "derCount": 54,
    "dieCount": 57,
    "dasCount": 28,
    "verbCount": 35,
    "samples": [
      {
        "germanWord": "Freund",
        "article": "der",
        "pluralForm": "-e",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "friend"
      },
      {
        "germanWord": "Leute",
        "article": "die",
        "pluralForm": "(Pl.)",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "people"
      },
      {
        "germanWord": "Kino",
        "article": "das",
        "pluralForm": "-s",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "movie theater"
      },
      {
        "germanWord": "fotografieren",
        "article": null,
        "pluralForm": null,
        "verbForms": null,
        "partOfSpeech": "VERB",
        "englishMeaning": "to photograph"
      }
    ]
  },
  {
    "chapterNumber": 3,
    "sublevel": "A1.1",
    "title": "In Hamburg",
    "totalWords": 156,
    "derCount": 51,
    "dieCount": 27,
    "dasCount": 24,
    "verbCount": 11,
    "samples": [
      {
        "germanWord": "Bahnhof",
        "article": "der",
        "pluralForm": "¨-e",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "train station"
      },
      {
        "germanWord": "Stadttour",
        "article": "die",
        "pluralForm": "-en",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "city tour"
      },
      {
        "germanWord": "Konzert",
        "article": "das",
        "pluralForm": "-e",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "concert"
      },
      {
        "germanWord": "sehen",
        "article": null,
        "pluralForm": null,
        "verbForms": "er sieht, hat gesehen",
        "partOfSpeech": "VERB",
        "englishMeaning": "to see"
      }
    ]
  },
  {
    "chapterNumber": 4,
    "sublevel": "A1.1",
    "title": "Guten Appetit!",
    "totalWords": 196,
    "derCount": 36,
    "dieCount": 40,
    "dasCount": 31,
    "verbCount": 30,
    "samples": [
      {
        "germanWord": "Apfelsaft",
        "article": "der",
        "pluralForm": "¨-e",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "apple juice"
      },
      {
        "germanWord": "Banane",
        "article": "die",
        "pluralForm": "-n",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "banana"
      },
      {
        "germanWord": "Brötchen",
        "article": "das",
        "pluralForm": "-",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "bread roll"
      },
      {
        "germanWord": "verbinden",
        "article": null,
        "pluralForm": null,
        "verbForms": "er verbindet, hat verbunden",
        "partOfSpeech": "VERB",
        "englishMeaning": "to connect"
      }
    ]
  },
  {
    "chapterNumber": 5,
    "sublevel": "A1.1",
    "title": "Alltag und Familie",
    "totalWords": 151,
    "derCount": 27,
    "dieCount": 43,
    "dasCount": 17,
    "verbCount": 22,
    "samples": [
      {
        "germanWord": "Alltag",
        "article": "der",
        "pluralForm": "(Sg.)",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "everyday life"
      },
      {
        "germanWord": "Bibliothek",
        "article": "die",
        "pluralForm": "-en",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "library"
      },
      {
        "germanWord": "Büro",
        "article": "das",
        "pluralForm": "-s",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "office"
      },
      {
        "germanWord": "besuchen",
        "article": null,
        "pluralForm": null,
        "verbForms": null,
        "partOfSpeech": "VERB",
        "englishMeaning": "to visit"
      }
    ]
  },
  {
    "chapterNumber": 6,
    "sublevel": "A1.1",
    "title": "Zeit mit Freunden",
    "totalWords": 144,
    "derCount": 20,
    "dieCount": 34,
    "dasCount": 20,
    "verbCount": 35,
    "samples": [
      {
        "germanWord": "Ski",
        "article": "der",
        "pluralForm": "-",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "ski"
      },
      {
        "germanWord": "Freizeitaktivität",
        "article": "die",
        "pluralForm": "-en",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "extracurricular activity"
      },
      {
        "germanWord": "Fitness-Studio",
        "article": "das",
        "pluralForm": "-s",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "gym"
      },
      {
        "germanWord": "feiern",
        "article": null,
        "pluralForm": null,
        "verbForms": null,
        "partOfSpeech": "VERB",
        "englishMeaning": "to celebrate"
      }
    ]
  },
  {
    "chapterNumber": 7,
    "sublevel": "A1.2",
    "title": "Arbeitsalltag",
    "totalWords": 139,
    "derCount": 28,
    "dieCount": 30,
    "dasCount": 15,
    "verbCount": 25,
    "samples": [
      {
        "germanWord": "Arbeitsalltag",
        "article": "der",
        "pluralForm": "(Sg.)",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "workday"
      },
      {
        "germanWord": "Reihenfolge",
        "article": "die",
        "pluralForm": "-n",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "sequence"
      },
      {
        "germanWord": "Paket",
        "article": "das",
        "pluralForm": "-e",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "package"
      },
      {
        "germanWord": "annehmen",
        "article": null,
        "pluralForm": null,
        "verbForms": "er nimmt an, hat angenommen",
        "partOfSpeech": "VERB",
        "englishMeaning": "to accept"
      }
    ]
  },
  {
    "chapterNumber": 8,
    "sublevel": "A1.2",
    "title": "Fit und gesund",
    "totalWords": 167,
    "derCount": 32,
    "dieCount": 37,
    "dasCount": 23,
    "verbCount": 41,
    "samples": [
      {
        "germanWord": "Comic",
        "article": "der",
        "pluralForm": "-s",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "comic book"
      },
      {
        "germanWord": "Chips",
        "article": "die",
        "pluralForm": "(Pl.)",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "crisps"
      },
      {
        "germanWord": "Experiment",
        "article": "das",
        "pluralForm": "-e",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "experiment"
      },
      {
        "germanWord": "leben",
        "article": null,
        "pluralForm": null,
        "verbForms": null,
        "partOfSpeech": "VERB",
        "englishMeaning": "live"
      }
    ]
  },
  {
    "chapterNumber": 9,
    "sublevel": "A1.2",
    "title": "Meine Wohnung",
    "totalWords": 137,
    "derCount": 27,
    "dieCount": 34,
    "dasCount": 20,
    "verbCount": 13,
    "samples": [
      {
        "germanWord": "Balkon",
        "article": "der",
        "pluralForm": "-e",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "balcony"
      },
      {
        "germanWord": "Kaffeemaschine",
        "article": "die",
        "pluralForm": "-n",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "coffee machine"
      },
      {
        "germanWord": "Arbeitszimmer",
        "article": "das",
        "pluralForm": "-",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "office"
      },
      {
        "germanWord": "ziehen",
        "article": null,
        "pluralForm": null,
        "verbForms": "er zieht, ist gezogen",
        "partOfSpeech": "VERB",
        "englishMeaning": "here: to move"
      }
    ]
  },
  {
    "chapterNumber": 10,
    "sublevel": "A1.2",
    "title": "Studium und Beruf",
    "totalWords": 112,
    "derCount": 23,
    "dieCount": 31,
    "dasCount": 18,
    "verbCount": 19,
    "samples": [
      {
        "germanWord": "Unterricht",
        "article": "der",
        "pluralForm": "(Sg.)",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "lessons"
      },
      {
        "germanWord": "Künstlerin",
        "article": "die",
        "pluralForm": "-nen",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "artist (f)"
      },
      {
        "germanWord": "Studium",
        "article": "das",
        "pluralForm": "Studien",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "studies"
      },
      {
        "germanWord": "betreuen",
        "article": null,
        "pluralForm": null,
        "verbForms": null,
        "partOfSpeech": "VERB",
        "englishMeaning": "to supervise"
      }
    ]
  },
  {
    "chapterNumber": 11,
    "sublevel": "A1.2",
    "title": "Die Jacke gefällt mir!",
    "totalWords": 161,
    "derCount": 36,
    "dieCount": 49,
    "dasCount": 22,
    "verbCount": 26,
    "samples": [
      {
        "germanWord": "Rock",
        "article": "der",
        "pluralForm": "¨-e",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "skirt"
      },
      {
        "germanWord": "Jacke",
        "article": "die",
        "pluralForm": "-n",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "jacket"
      },
      {
        "germanWord": "Hemd",
        "article": "das",
        "pluralForm": "-en",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "shirt"
      },
      {
        "germanWord": "gefallen",
        "article": null,
        "pluralForm": null,
        "verbForms": "er gefällt, hat gefallen",
        "partOfSpeech": "VERB",
        "englishMeaning": "to please, to be liked"
      }
    ]
  },
  {
    "chapterNumber": 12,
    "sublevel": "A1.2",
    "title": "Ab in den Urlaub!",
    "totalWords": 152,
    "derCount": 41,
    "dieCount": 44,
    "dasCount": 16,
    "verbCount": 22,
    "samples": [
      {
        "germanWord": "Badeurlaub",
        "article": "der",
        "pluralForm": "-e",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "beach holiday"
      },
      {
        "germanWord": "Badehose",
        "article": "die",
        "pluralForm": "-n",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "swimming trunks"
      },
      {
        "germanWord": "Gepäck",
        "article": "das",
        "pluralForm": "(Sg.)",
        "verbForms": null,
        "partOfSpeech": "NOUN",
        "englishMeaning": "luggage"
      },
      {
        "germanWord": "einpacken",
        "article": null,
        "pluralForm": null,
        "verbForms": null,
        "partOfSpeech": "VERB",
        "englishMeaning": "to pack"
      }
    ]
  }
];
