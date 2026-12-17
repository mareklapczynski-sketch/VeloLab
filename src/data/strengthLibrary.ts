// Biblioteka ćwiczeń siłowych pod kolarstwo (gumy Trex + masa ciała).
// Animacje: ExerciseGymGifsDB (github.com/JahelCuadrado/ExerciseGymGifsDB) z CDN jsDelivr,
// przypięte do commita. Pliki nie są kopiowane do repozytorium – prawa należą do autorów GIF-ów.

export const GIF_DB_BASE =
  'https://cdn.jsdelivr.net/gh/JahelCuadrado/ExerciseGymGifsDB@f6d16e977fbee3c04295311c44cb8374ca8ff182/';

export type MuscleGroup =
  | 'nogi'
  | 'tyl'
  | 'biodra'
  | 'core'
  | 'plecy'
  | 'push'
  | 'lydki'
  | 'moc'
  | 'mobilnosc';

export type ExerciseMode = 'strength' | 'power' | 'stability' | 'mobility';

export interface LibraryExercise {
  id: string;
  name: string;
  group: MuscleGroup;
  mode: ExerciseMode;
  equipment: 'guma' | 'masa ciała';
  level: 1 | 2 | 3;
  unit: 'reps' | 'time';
  perSide?: boolean;
  gif: string; // ścieżka w ExerciseGymGifsDB bez rozszerzenia
  cue: string; // najważniejsza wskazówka techniczna
  why: string; // co daje na rowerze
}

export const MUSCLE_GROUP_LABELS: Record<MuscleGroup, string> = {
  nogi: 'Nogi – siła jednonóż',
  tyl: 'Tylna taśma (pośladki, dwugłowe)',
  biodra: 'Stabilizacja bioder',
  core: 'Core i antyrotacja',
  plecy: 'Plecy i postawa',
  push: 'Obręcz barkowa i ramiona',
  lydki: 'Łydki i ścięgno Achillesa',
  moc: 'Moc i dynamika',
  mobilnosc: 'Mobilność',
};

export const STRENGTH_LIBRARY: LibraryExercise[] = [
  // --- Nogi
  { id: 'split-squat-band', name: 'Przysiad bułgarski z gumą', group: 'nogi', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', perSide: true, gif: 'quads/band-single-leg-split-squat', cue: 'Kolano przedniej nogi nad drugim palcem stopy, schodź 3 s w dół.', why: 'Siła jednej nogi w fazie nacisku na pedał (godz. 12–5).' },
  { id: 'split-squat-bw', name: 'Przysiad bułgarski (tylna noga na krześle)', group: 'nogi', mode: 'strength', equipment: 'masa ciała', level: 1, unit: 'reps', perSide: true, gif: 'glutes/one-leg-squat', cue: 'Tułów lekko pochylony, ciężar na pięcie przedniej nogi.', why: 'Wyrównuje siłę lewej i prawej nogi.' },
  { id: 'band-squat', name: 'Przysiad z gumą pod stopami', group: 'nogi', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'glutes/band-squat', cue: 'Rączki przy barkach, kolana na zewnątrz, plecy proste.', why: 'Ogólna siła czworogłowych i pośladków.' },
  { id: 'band-step-up', name: 'Wejście na podwyższenie z gumą', group: 'nogi', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', perSide: true, gif: 'glutes/band-step-up', cue: 'Wypychaj się nogą na podwyższeniu, nie odbijaj się dolną.', why: 'Przenosi się wprost na podjazdy na stojąco.' },
  { id: 'forward-lunge', name: 'Wykrok w przód', group: 'nogi', mode: 'strength', equipment: 'masa ciała', level: 1, unit: 'reps', perSide: true, gif: 'glutes/forward-lunge-male', cue: 'Krok na tyle długi, by oba kolana tworzyły kąt ~90°.', why: 'Siła i równowaga każdej nogi osobno.' },
  { id: 'curtsey-squat', name: 'Przysiad krzyżowy (curtsey)', group: 'nogi', mode: 'strength', equipment: 'masa ciała', level: 2, unit: 'reps', perSide: true, gif: 'glutes/curtsey-squat', cue: 'Noga zakroczna przechodzi skosem za przednią, biodra przodem.', why: 'Pośladek średni – kolano nie ucieka do ramy.' },

  // --- Tylna taśma
  { id: 'band-sldl', name: 'Martwy ciąg na prostych nogach z gumą', group: 'tyl', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'glutes/band-stiff-leg-deadlift', cue: 'Biodra w tył, plecy neutralne, kolana lekko ugięte.', why: 'Dwugłowe i pośladki – mocniejsze ciągnięcie przez dolny martwy punkt.' },
  { id: 'band-pull-through', name: 'Przeciąganie gumy między nogami (pull-through)', group: 'tyl', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'glutes/band-pull-through', cue: 'Ruch z bioder, na górze mocne spięcie pośladków.', why: 'Uczy wyprostu biodra – główne źródło mocy na pedale.' },
  { id: 'glute-bridge-march', name: 'Mostek biodrowy z marszem', group: 'tyl', mode: 'stability', equipment: 'masa ciała', level: 1, unit: 'reps', perSide: true, gif: 'glutes/glute-bridge-march', cue: 'Miednica nie opada przy unoszeniu kolana.', why: 'Pośladki i stabilna miednica na siodełku.' },
  { id: 'single-leg-bridge', name: 'Mostek jednonóż', group: 'tyl', mode: 'strength', equipment: 'masa ciała', level: 2, unit: 'reps', perSide: true, gif: 'glutes/single-leg-bridge-with-outstretched-leg', cue: 'Pchaj piętą, biodra na jednej wysokości.', why: 'Siła pośladka jednej nogi.' },
  { id: 'band-hip-extension', name: 'Wyprost biodra w opadzie z gumą', group: 'tyl', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', perSide: true, gif: 'glutes/band-bent-over-hip-extension', cue: 'Brzuch napięty, bez wyginania lędźwi.', why: 'Pośladek wielki w pozycji podobnej do kolarskiej.' },
  { id: 'standing-leg-curl', name: 'Uginanie nogi stojąc z opaską', group: 'tyl', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', perSide: true, gif: 'hamstrings/standing-single-leg-curl', cue: 'Udo nieruchome, pięta do pośladka, powrót 3 s.', why: 'Dwugłowe uda – faza ciągnięcia pedału.' },

  // --- Biodra
  { id: 'band-abduction', name: 'Odwodzenie bioder siedząc z gumą', group: 'biodra', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'abductors/resistance-band-seated-hip-abduction', cue: 'Guma nad kolanami, kolana na zewnątrz i pauza 1 s.', why: 'Kolano prowadzone prosto nad pedałem.' },
  { id: 'monster-walk', name: 'Monster walk z gumą przy kostkach', group: 'biodra', mode: 'stability', equipment: 'guma', level: 1, unit: 'reps', perSide: true, gif: 'glutes/monster-walk', cue: 'Półprzysiad, małe kroki w bok, guma cały czas napięta.', why: 'Pośladek średni – mniej bólu kolan na długich jazdach.' },
  { id: 'side-plank-abduction', name: 'Deska bokiem z unoszeniem nogi', group: 'biodra', mode: 'stability', equipment: 'masa ciała', level: 2, unit: 'reps', perSide: true, gif: 'abductors/side-bridge-hip-abduction', cue: 'Biodra wysoko, noga w linii tułowia.', why: 'Boczna stabilizacja tułowia i bioder.' },
  { id: 'copenhagen', name: 'Deska Kopenhaska (stopa na kanapie)', group: 'biodra', mode: 'stability', equipment: 'masa ciała', level: 3, unit: 'time', perSide: true, gif: 'adductors/side-plank-hip-adduction', cue: 'Zacznij od podparcia kolana, potem przejdź na stopę.', why: 'Przywodziciele – stabilne kolano i mniej urazów pachwiny.' },

  // --- Core
  { id: 'pallof', name: 'Wyciskanie Pallofa z gumą', group: 'core', mode: 'stability', equipment: 'guma', level: 1, unit: 'reps', perSide: true, gif: 'abs/band-horizontal-pallof-press', cue: 'Nie pozwól gumie obrócić tułowia, wydech przy wypchnięciu.', why: 'Stabilny tułów przy mocnym pedałowaniu na stojąco.' },
  { id: 'dead-bug', name: 'Dead bug', group: 'core', mode: 'stability', equipment: 'masa ciała', level: 1, unit: 'reps', perSide: true, gif: 'abs/dead-bug', cue: 'Lędźwie przyklejone do podłogi, ruch powolny.', why: 'Core pracuje, gdy kończyny się ruszają – jak na rowerze.' },
  { id: 'side-plank', name: 'Deska bokiem', group: 'core', mode: 'stability', equipment: 'masa ciała', level: 1, unit: 'time', perSide: true, gif: 'abs/side-bridge-v-2', cue: 'Prosta linia od głowy do stóp, biodra nie opadają.', why: 'Mięśnie skośne – mniej kołysania na siodełku.' },
  { id: 'plank-leg-lift', name: 'Deska z unoszeniem nogi', group: 'core', mode: 'stability', equipment: 'masa ciała', level: 2, unit: 'time', gif: 'abs/power-point-plank', cue: 'Miednica równo, noga unoszona bez skrętu bioder.', why: 'Wytrzymałość tułowia w pozycji aero.' },
  { id: 'reverse-plank', name: 'Deska tyłem z unoszeniem nogi', group: 'core', mode: 'stability', equipment: 'masa ciała', level: 2, unit: 'reps', perSide: true, gif: 'abs/reverse-plank-with-leg-lift', cue: 'Biodra wysoko, pośladki napięte przez cały czas.', why: 'Tylna taśma i prostowniki grzbietu.' },
  { id: 'band-leg-raise', name: 'Unoszenie prostych nóg leżąc z gumą', group: 'core', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', gif: 'abs/band-lying-straight-leg-raise', cue: 'Lędźwie przy podłodze, opuszczaj powoli.', why: 'Zginacze bioder i dolny brzuch – szybszy powrót pedału.' },

  // --- Plecy
  { id: 'band-row', name: 'Wiosłowanie z gumą', group: 'plecy', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'upper-back/resistance-band-seated-straight-back-row', cue: 'Zacznij ściągnięciem łopatek, łokcie blisko tułowia.', why: 'Postawa na rowerze, mniej garbienia.' },
  { id: 'face-pull', name: 'Przyciąganie gumy do twarzy (face pull)', group: 'plecy', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'delts/band-standing-rear-delt-row', cue: 'Łokcie wysoko, kciuki na zewnątrz na końcu ruchu.', why: 'Tylne aktony barków – mniej bólu karku.' },
  { id: 'reverse-fly', name: 'Rozpiętki odwrotne z gumą', group: 'plecy', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'delts/band-reverse-fly', cue: 'Ramiona prawie proste, ściągaj łopatki.', why: 'Otwiera klatkę po godzinach w pozycji pochylonej.' },
  { id: 'y-raise', name: 'Unoszenie ramion w Y z gumą', group: 'plecy', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', gif: 'delts/band-y-raise', cue: 'Barki z dala od uszu, ruch kontrolowany.', why: 'Dolna część czworobocznego – zdrowe barki.' },
  { id: 'skier', name: 'Narciarz – ściąganie gumy prostymi ramionami', group: 'plecy', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'lats/cable-pushdown-straight-arm-v-2', cue: 'Łokcie lekko ugięte i zablokowane, ruch półkolem do ud.', why: 'Najszersze grzbietu – stabilizacja przy szarpaniu kierownicą.' },
  { id: 'swimmer', name: 'Pływak – wyprost grzbietu leżąc', group: 'plecy', mode: 'stability', equipment: 'masa ciała', level: 1, unit: 'time', gif: 'glutes/swimmer-kicks-v-2-male', cue: 'Głowa w przedłużeniu kręgosłupa, małe ruchy kończyn.', why: 'Prostowniki grzbietu – mniej bólu lędźwi na długich trasach.' },

  // --- Push
  { id: 'push-up', name: 'Pompki', group: 'push', mode: 'strength', equipment: 'masa ciała', level: 2, unit: 'reps', gif: 'pectorals/push-up', cue: 'Ciało w jednej linii, łokcie ~45° od tułowia.', why: 'Mocne podparcie na kierownicy, zwłaszcza na stojąco.' },
  { id: 'incline-push-up', name: 'Pompki na podwyższeniu', group: 'push', mode: 'strength', equipment: 'masa ciała', level: 1, unit: 'reps', gif: 'pectorals/incline-push-up', cue: 'Dłonie na krześle lub kanapie, tułów sztywny.', why: 'Łatwiejsza wersja pompek na start.' },
  { id: 'scapula-push-up', name: 'Pompki łopatkowe', group: 'push', mode: 'stability', equipment: 'masa ciała', level: 1, unit: 'reps', gif: 'serratus-anterior/scapula-push-up', cue: 'Ręce proste, ruch tylko łopatkami.', why: 'Mięsień zębaty – stabilne barki przy długiej jeździe.' },
  { id: 'band-press', name: 'Wyciskanie gumy nad głowę', group: 'push', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'delts/band-shoulder-press', cue: 'Żebra w dół, nie wyginaj lędźwi.', why: 'Równowaga barków po pracy pleców.' },

  // --- Łydki
  { id: 'band-calf-raise', name: 'Wspięcia na palce jednonóż z gumą', group: 'lydki', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', perSide: true, gif: 'calves/band-single-leg-calf-raise', cue: 'Pełny zakres, 2 s pauzy na górze, 3 s w dół.', why: 'Łydka przenosi moc przez stopę na pedał.' },
  { id: 'calf-raise', name: 'Wspięcia na palce', group: 'lydki', mode: 'strength', equipment: 'masa ciała', level: 1, unit: 'reps', gif: 'calves/bodyweight-standing-calf-raise', cue: 'Powoli w dół, możesz stanąć na stopniu.', why: 'Zdrowe ścięgno Achillesa.' },

  // --- Moc
  { id: 'jump-squat', name: 'Przysiad z wyskokiem', group: 'moc', mode: 'power', equipment: 'masa ciała', level: 2, unit: 'reps', gif: 'glutes/jump-squat', cue: 'Maksymalnie dynamicznie w górę, miękkie lądowanie.', why: 'Szybkość rekrutacji włókien – sprinty i ataki.' },
  { id: 'split-jump', name: 'Wykroki z przeskokiem', group: 'moc', mode: 'power', equipment: 'masa ciała', level: 3, unit: 'reps', gif: 'glutes/lunge-with-jump', cue: 'Ląduj cicho, kolano nad stopą.', why: 'Moc jednej nogi – dynamiczne zrywy.' },

  // --- Mobilność
  { id: 'worlds-greatest', name: 'Wykrok z rotacją (world’s greatest stretch)', group: 'mobilnosc', mode: 'mobility', equipment: 'masa ciała', level: 1, unit: 'time', perSide: true, gif: 'hamstrings/world-greatest-stretch', cue: 'Biodro w dół, rotuj klatkę w stronę przedniej nogi.', why: 'Otwiera zginacze bioder skrócone przez siedzenie na rowerze.' },
  { id: 'hamstring-stretch', name: 'Rozciąganie dwugłowych leżąc', group: 'mobilnosc', mode: 'mobility', equipment: 'masa ciała', level: 1, unit: 'time', perSide: true, gif: 'hamstrings/hamstring-stretch', cue: 'Druga noga płasko na podłodze, bez szarpania.', why: 'Swobodniejsza pozycja w dolnym chwycie.' },
  { id: 'piriformis-stretch', name: 'Rozciąganie mięśnia gruszkowatego siedząc', group: 'mobilnosc', mode: 'mobility', equipment: 'masa ciała', level: 1, unit: 'time', perSide: true, gif: 'glutes/seated-piriformis-stretch', cue: 'Kostka na kolanie, pochyl się z prostymi plecami.', why: 'Mniej napięcia w pośladku i lędźwiach.' },
  { id: 'calf-stretch', name: 'Rozciąganie łydek przy ścianie', group: 'mobilnosc', mode: 'mobility', equipment: 'masa ciała', level: 1, unit: 'time', perSide: true, gif: 'calves/calf-stretch-with-hands-against-wall', cue: 'Pięta tylnej nogi na podłodze.', why: 'Elastyczne łydki i Achilles.' },
  { id: 'lat-stretch', name: 'Rozciąganie najszerszego grzbietu przy krześle', group: 'mobilnosc', mode: 'mobility', equipment: 'masa ciała', level: 1, unit: 'time', gif: 'lats/back-pec-stretch', cue: 'Dłonie na oparciu, biodra w tył, klatka w dół.', why: 'Otwiera barki i odcinek piersiowy.' },
];

export function getLibraryExercise(id: string): LibraryExercise | undefined {
  return STRENGTH_LIBRARY.find((e) => e.id === id);
}

export function libraryGifUrls(ex: LibraryExercise): { gifUrl: string; thumbUrl: string } {
  return { gifUrl: `${GIF_DB_BASE}${ex.gif}.gif`, thumbUrl: `${GIF_DB_BASE}${ex.gif}.thumb.webp` };
}
