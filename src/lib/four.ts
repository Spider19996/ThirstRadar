/** Country (ISO code), its German name and how many hours it is ahead of UTC, without summer time. */
const COUNTRIES = `
  AF Afghanistan 4.5, AL Albanien 1, DZ Algerien 1, AD Andorra 1,
  AO Angola 1, AG Antigua und Barbuda -4, AR Argentinien -3, AM Armenien 4,
  AU Australien 10, AT Österreich 1, AZ Aserbaidschan 4, BS Bahamas -5,
  BH Bahrain 3, BD Bangladesch 6, BB Barbados -4, BY Belarus 3,
  BE Belgien 1, BZ Belize -6, BJ Benin 1, BT Bhutan 6,
  BO Bolivien -4, BA Bosnien 1, BW Botswana 2, BR Brasilien -3,
  BN Brunei 8, BG Bulgarien 2, BF Burkina Faso 0, BI Burundi 2,
  CV Kap Verde -1, KH Kambodscha 7, CM Kamerun 1, CA Kanada -5,
  CF Zentralafrikan. Republik 1, TD Tschad 1, CL Chile -4, CN China 8,
  CO Kolumbien -5, KM Komoren 3, CG Kongo 1, CR Costa Rica -6,
  HR Kroatien 1, CU Kuba -5, CY Zypern 2, CZ Tschechien 1,
  CD Kongo (DR) 2, DK Dänemark 1, DJ Dschibuti 3, DM Dominica -4,
  DO Dominikanische Republik -4, EC Ecuador -5, EG Ägypten 2, SV El Salvador -6,
  GQ Äquatorialguinea 1, ER Eritrea 3, EE Estland 2, ET Äthiopien 3,
  FJ Fidschi 12, FI Finnland 2, FR Frankreich 1, GA Gabun 1,
  GM Gambia 0, GE Georgien 4, DE Deutschland 1, GH Ghana 0,
  GR Griechenland 2, GD Grenada -4, GT Guatemala -6, GN Guinea 0,
  GW Guinea-Bissau 0, GY Guyana -4, HT Haiti -5, HN Honduras -6,
  HU Ungarn 1, IS Island 0, IN Indien 5.5, ID Indonesien 7,
  IR Iran 3.5, IQ Irak 3, IE Irland 0, IL Israel 2,
  IT Italien 1, CI Elfenbeinküste 0, JM Jamaika -5, JP Japan 9,
  JO Jordanien 2, KZ Kasachstan 6, KE Kenia 3, KI Kiribati 14,
  KW Kuwait 3, KG Kirgisistan 6, LA Laos 7, LV Lettland 2,
  LB Libanon 2, LS Lesotho 2, LR Liberia 0, LY Libyen 2,
  LT Litauen 2, LU Luxemburg 1, MK Nordmazedonien 1, MG Madagaskar 3,
  MW Malawi 2, MY Malaysia 8, MV Malediven 5, ML Mali 0,
  MT Malta 1, MH Marshallinseln 12, MR Mauretanien 0, MU Mauritius 4,
  MX Mexiko -6, MD Moldau 2, MC Monaco 1, MN Mongolei 8,
  ME Montenegro 1, MA Marokko 1, MZ Mosambik 2, MM Myanmar 6.5,
  NA Namibia 2, NR Nauru 12, NP Nepal 5.75, NL Niederlande 1,
  NZ Neuseeland 12, NI Nicaragua -6, NE Niger 1, NG Nigeria 1,
  KP Nordkorea 9, NO Norwegen 1, OM Oman 4, PK Pakistan 5,
  PW Palau 9, PS Palästina 2, PA Panama -5, PG Papua-Neuguinea 10,
  PY Paraguay -4, PE Peru -5, PH Philippinen 8, PL Polen 1,
  PT Portugal 0, QA Katar 3, RO Rumänien 2, RU Russland 3,
  RW Ruanda 2, KN St. Kitts & Nevis -4, LC St. Lucia -4, VC St. Vincent -4,
  WS Samoa 13, SM San Marino 1, ST São Tomé 0, SA Saudi-Arabien 3,
  SN Senegal 0, RS Serbien 1, SC Seychellen 4, SL Sierra Leone 0,
  SG Singapur 8, SK Slowakei 1, SI Slowenien 1, SB Salomonen 11,
  SO Somalia 3, ZA Südafrika 2, SS Südsudan 2, ES Spanien 1,
  LK Sri Lanka 5.5, SD Sudan 2, SR Suriname -3, SZ Eswatini 2,
  SE Schweden 1, CH Schweiz 1, SY Syrien 2, TJ Tadschikistan 5,
  TZ Tansania 3, TH Thailand 7, TL Timor-Leste 9, TG Togo 0,
  TO Tonga 13, TT Trinidad & Tobago -4, TN Tunesien 1, TR Türkei 3,
  TM Turkmenistan 5, TV Tuvalu 12, UG Uganda 3, UA Ukraine 2,
  AE VAE 4, GB UK 0, US USA -5, UY Uruguay -3,
  UZ Usbekistan 5, VU Vanuatu 11, VA Vatikanstadt 1, VE Venezuela -4,
  VN Vietnam 7, YE Jemen 3, ZM Sambia 2, ZW Simbabwe 2
`;

const countries = COUNTRIES.split(',').map((entry) => {
  const words = entry.trim().split(' ');
  return { code: words[0], german: words.slice(1, -1).join(' '), offset: Number(words.at(-1)) };
});

export const flag = (code: string) => String.fromCodePoint(...[...code].map((l) => 0x1f1a5 + l.charCodeAt(0)));

/** The country where it has most recently struck four; `pick` (0 to 1) chooses among those showing the same time. */
export function fourOClock(now: Date, pick: number, language = 'de'): { code: string; country: string; time: string } | undefined {
  const late = countries.map((c) => ({ ...c, time: new Date(now.getTime() + c.offset * 3_600_000).toISOString().slice(11, 16) })).filter((c) => c.time >= '16:');
  const first = late.map((c) => c.time).sort()[0];
  const there = late.filter((c) => c.time === first);
  const found = there[Math.floor(pick * there.length)];
  if (!found) return undefined;
  // The list is in German; other languages have their own names for the codes.
  const country = language.startsWith('de') ? found.german : (new Intl.DisplayNames([language], { type: 'region' }).of(found.code) ?? found.german);
  return { code: found.code, country, time: found.time };
}
