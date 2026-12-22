/** "Cheers" around the world; one is picked at random, whatever the app's language. */
export const TOASTS = [
  'Prost!', 'Cheers!', 'Zum Wohl!', 'Stößchen!', 'Hoch die Tassen!', 'Nich lang schnacken, Kopp in Nacken!', // German
  'Santé !', 'Tchin-tchin !', // French
  '¡Salud!', '¡Chinchín!', '¡Arriba, abajo, al centro y pa’ dentro!', // Spanish
  'Salute!', 'Cin cin!', // Italian
  'Proost!', // Dutch
  'Gesondheid!', // Afrikaans
  'Saúde!', // Portuguese
  'Salut!', // Catalan
  'Topa!', // Basque
  'Skål!', // Danish, Norwegian, Swedish
  'Skál!', // Icelandic
  'Kippis!', // Finnish
  'Terviseks!', // Estonian
  'Priekā!', // Latvian
  'Į sveikatą!', // Lithuanian
  'Na zdrowie!', // Polish
  'Na zdraví!', // Czech
  'Na zdravie!', // Slovak
  'Na zdravje!', // Slovenian
  'Živjeli!', // Croatian
  'Живели!', // Serbian
  'На здраве!', // Bulgarian
  'Будьмо!', // Ukrainian
  'За здоровье!', // Russian
  'Egészségedre!', // Hungarian
  'Noroc!', // Romanian
  'Gëzuar!', // Albanian
  'Γεια μας!', // Greek
  'Şerefe!', // Turkish
  'Sláinte!', // Irish
  'Iechyd da!', // Welsh
  'L’Chaim! לחיים', // Hebrew
  'في صحتك!', // Arabic
  'به سلامتی!', // Persian
  'चीयर्स!', // Hindi
  '乾杯！ Kanpai!', // Japanese
  '干杯！ Gānbēi!', // Chinese
  '건배! Geonbae!', // Korean
  'ชนแก้ว! Chon kaeo!', // Thai
  'Một, hai, ba, dô!', // Vietnamese
  'Tagay!', // Filipino
  'Maisha marefu!', // Swahili
  'Ōkole maluna!', // Hawaiian
  'Mauri ora!', // Māori
  'Je via sano!', // Esperanto
];

export const randomToast = () => TOASTS[Math.floor(Math.random() * TOASTS.length)];
