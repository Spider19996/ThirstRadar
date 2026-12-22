/** Countries (ISO code) with the time zone of their best known part. */
const COUNTRIES = `
  AF Asia/Kabul,AL Europe/Tirane,DZ Africa/Algiers,AD Europe/Andorra,AO Africa/Luanda,AG America/Antigua,
  AR America/Argentina/Buenos_Aires,AM Asia/Yerevan,AU Australia/Sydney,AT Europe/Vienna,AZ Asia/Baku,BS America/Nassau,
  BH Asia/Bahrain,BD Asia/Dhaka,BB America/Barbados,BY Europe/Minsk,BE Europe/Brussels,BZ America/Belize,
  BJ Africa/Porto-Novo,BT Asia/Thimphu,BO America/La_Paz,BA Europe/Sarajevo,BW Africa/Gaborone,BR America/Sao_Paulo,
  BN Asia/Brunei,BG Europe/Sofia,BF Africa/Ouagadougou,BI Africa/Bujumbura,CV Atlantic/Cape_Verde,KH Asia/Phnom_Penh,
  CM Africa/Douala,CA America/Toronto,CF Africa/Bangui,TD Africa/Ndjamena,CL America/Santiago,CN Asia/Shanghai,
  CO America/Bogota,KM Indian/Comoro,CG Africa/Brazzaville,CR America/Costa_Rica,HR Europe/Zagreb,CU America/Havana,
  CY Asia/Nicosia,CZ Europe/Prague,CD Africa/Lubumbashi,DK Europe/Copenhagen,DJ Africa/Djibouti,DM America/Dominica,
  DO America/Santo_Domingo,EC America/Guayaquil,EG Africa/Cairo,SV America/El_Salvador,GQ Africa/Malabo,ER Africa/Asmara,
  EE Europe/Tallinn,ET Africa/Addis_Ababa,FJ Pacific/Fiji,FI Europe/Helsinki,FR Europe/Paris,GA Africa/Libreville,
  GM Africa/Banjul,GE Asia/Tbilisi,DE Europe/Berlin,GH Africa/Accra,GR Europe/Athens,GD America/Grenada,
  GT America/Guatemala,GN Africa/Conakry,GW Africa/Bissau,GY America/Guyana,HT America/Port-au-Prince,HN America/Tegucigalpa,
  HU Europe/Budapest,IS Atlantic/Reykjavik,IN Asia/Kolkata,ID Asia/Jakarta,IR Asia/Tehran,IQ Asia/Baghdad,
  IE Europe/Dublin,IL Asia/Jerusalem,IT Europe/Rome,CI Africa/Abidjan,JM America/Jamaica,JP Asia/Tokyo,
  JO Asia/Amman,KZ Asia/Almaty,KE Africa/Nairobi,KI Pacific/Kiritimati,KW Asia/Kuwait,KG Asia/Bishkek,
  LA Asia/Vientiane,LV Europe/Riga,LB Asia/Beirut,LS Africa/Maseru,LR Africa/Monrovia,LY Africa/Tripoli,
  LT Europe/Vilnius,LU Europe/Luxembourg,MK Europe/Skopje,MG Indian/Antananarivo,MW Africa/Blantyre,MY Asia/Kuala_Lumpur,
  MV Indian/Maldives,ML Africa/Bamako,MT Europe/Malta,MH Pacific/Majuro,MR Africa/Nouakchott,MU Indian/Mauritius,
  MX America/Mexico_City,MD Europe/Chisinau,MC Europe/Monaco,MN Asia/Ulaanbaatar,ME Europe/Podgorica,MA Africa/Casablanca,
  MZ Africa/Maputo,MM Asia/Yangon,NA Africa/Windhoek,NR Pacific/Nauru,NP Asia/Kathmandu,NL Europe/Amsterdam,
  NZ Pacific/Auckland,NI America/Managua,NE Africa/Niamey,NG Africa/Lagos,KP Asia/Pyongyang,NO Europe/Oslo,
  OM Asia/Muscat,PK Asia/Karachi,PW Pacific/Palau,PS Asia/Hebron,PA America/Panama,PG Pacific/Port_Moresby,
  PY America/Asuncion,PE America/Lima,PH Asia/Manila,PL Europe/Warsaw,PT Europe/Lisbon,QA Asia/Qatar,
  RO Europe/Bucharest,RU Europe/Moscow,RW Africa/Kigali,KN America/St_Kitts,LC America/St_Lucia,VC America/St_Vincent,
  WS Pacific/Apia,SM Europe/San_Marino,ST Africa/Sao_Tome,SA Asia/Riyadh,SN Africa/Dakar,RS Europe/Belgrade,
  SC Indian/Mahe,SL Africa/Freetown,SG Asia/Singapore,SK Europe/Bratislava,SI Europe/Ljubljana,SB Pacific/Guadalcanal,
  SO Africa/Mogadishu,ZA Africa/Johannesburg,SS Africa/Juba,ES Europe/Madrid,LK Asia/Colombo,SD Africa/Khartoum,
  SR America/Paramaribo,SZ Africa/Mbabane,SE Europe/Stockholm,CH Europe/Zurich,SY Asia/Damascus,TJ Asia/Dushanbe,
  TZ Africa/Dar_es_Salaam,TH Asia/Bangkok,TL Asia/Dili,TG Africa/Lome,TO Pacific/Tongatapu,TT America/Port_of_Spain,
  TN Africa/Tunis,TR Europe/Istanbul,TM Asia/Ashgabat,TV Pacific/Funafuti,UG Africa/Kampala,UA Europe/Kyiv,
  AE Asia/Dubai,GB Europe/London,US America/New_York,UY America/Montevideo,UZ Asia/Tashkent,VU Pacific/Efate,
  VA Europe/Vatican,VE America/Caracas,VN Asia/Ho_Chi_Minh,YE Asia/Aden,ZM Africa/Lusaka,ZW Africa/Harare
`;

const CITIES: Record<string, string> = {
  BR: 'São Paulo', IN: 'Mumbai', VN: 'Ho-Chi-Minh-Stadt', UA: 'Kyiv', AU: 'Sydney', AG: 'St. John’s', KN: 'Basseterre', LC: 'Castries', VC: 'Kingstown', TT: 'Port of Spain',
  MH: 'Majuro', KI: 'Kiritimati', SC: 'Victoria', VU: 'Port Vila', SB: 'Honiara', PW: 'Koror', MV: 'Malé', KM: 'Moroni', ST: 'São Tomé', TO: 'Nukuʻalofa',
};
/** German names where they differ; other languages get the international ones. */
const GERMAN: Record<string, string> = {
  Vienna: 'Wien', Zurich: 'Zürich', Rome: 'Rom', Warsaw: 'Warschau', Copenhagen: 'Kopenhagen', Prague: 'Prag', Lisbon: 'Lissabon', Athens: 'Athen', Brussels: 'Brüssel',
  Belgrade: 'Belgrad', Bucharest: 'Bukarest', Moscow: 'Moskau', Tirane: 'Tirana', Algiers: 'Algier', Cairo: 'Kairo', Tokyo: 'Tokio', Shanghai: 'Shanghai', Havana: 'Havanna',
  Kathmandu: 'Kathmandu', Singapore: 'Singapur', Jerusalem: 'Jerusalem', Damascus: 'Damaskus', Tehran: 'Teheran', Baghdad: 'Bagdad', Riyadh: 'Riad', Tunis: 'Tunis',
  Reykjavik: 'Reykjavík', Luxembourg: 'Luxemburg', Vatican: 'Vatikanstadt', 'Mexico City': 'Mexiko-Stadt', Yerevan: 'Jerewan', Tbilisi: 'Tiflis', Tashkent: 'Taschkent',
};

const clock = COUNTRIES.split(',').map((entry) => {
  const [code, timeZone] = entry.trim().split(' ');
  // The zone is named after the city people know, apart from a few.
  const city = CITIES[code] ?? timeZone.split('/').pop()!.replace(/_/g, ' ');
  return { code, city, format: new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) };
});

export const flag = (code: string) => String.fromCodePoint(...[...code].map((l) => 0x1f1a5 + l.charCodeAt(0)));

/** The country where it has most recently struck four; `pick` (0 to 1) chooses among those showing the same time. */
export function fourOClock(now: Date, pick: number, german = false): { code: string; city: string; time: string } | undefined {
  const late = clock.map((c) => ({ code: c.code, city: (german && GERMAN[c.city]) || c.city, time: c.format.format(now) })).filter((c) => c.time >= '16:');
  const first = late.map((c) => c.time).sort()[0];
  const there = late.filter((c) => c.time === first);
  return there[Math.floor(pick * there.length)];
}
