// Alpha-2 (nuestro COUNTRIES) -> id numérico ISO-3166-1 usado por el topojson
// de world-atlas (countries-110m.json), para el mapa mundi de analíticas.
// Países que no aparecen en esta tabla no existen como región separada en el
// atlas de baja resolución (110m) — casi siempre territorios muy pequeños —
// y simplemente no se pueden colorear en el mapa (su actividad sigue
// contándose en las listas de países del panel, solo no en el mapa).
export const COUNTRY_ALPHA2_TO_TOPOJSON_ID: Record<string, string> = {
  AF: "004", // Afganistán
  AL: "008", // Albania
  DE: "276", // Alemania
  // AD Andorra — sin feature propia en el atlas 110m
  AO: "024", // Angola
  // AG Antigua y Barbuda — sin feature propia en el atlas 110m
  SA: "682", // Arabia Saudita
  DZ: "012", // Argelia
  AR: "032", // Argentina
  AM: "051", // Armenia
  AU: "036", // Australia
  AT: "040", // Austria
  AZ: "031", // Azerbaiyán
  BS: "044", // Bahamas
  // BH Baréin — sin feature propia en el atlas 110m
  BD: "050", // Bangladés
  // BB Barbados — sin feature propia en el atlas 110m
  BE: "056", // Bélgica
  BZ: "084", // Belice
  BJ: "204", // Benín
  BT: "064", // Bután
  BY: "112", // Bielorrusia
  BO: "068", // Bolivia
  BA: "070", // Bosnia y Herzegovina
  BW: "072", // Botsuana
  BR: "076", // Brasil
  BN: "096", // Brunéi
  BG: "100", // Bulgaria
  BF: "854", // Burkina Faso
  BI: "108", // Burundi
  // CV Cabo Verde — sin feature propia en el atlas 110m
  KH: "116", // Camboya
  CM: "120", // Camerún
  CA: "124", // Canadá
  QA: "634", // Catar
  KZ: "398", // Kazajistán
  TD: "148", // Chad
  CL: "152", // Chile
  CN: "156", // China
  CY: "196", // Chipre
  // VA Ciudad del Vaticano — sin feature propia en el atlas 110m
  CO: "170", // Colombia
  // KM Comoras — sin feature propia en el atlas 110m
  KP: "408", // Corea del Norte
  KR: "410", // Corea del Sur
  CI: "384", // Costa de Marfil (topojson: Côte d'Ivoire)
  CR: "188", // Costa Rica
  HR: "191", // Croacia
  CU: "192", // Cuba
  DK: "208", // Dinamarca
  // DM Dominica — sin feature propia en el atlas 110m
  EC: "218", // Ecuador
  EG: "818", // Egipto
  SV: "222", // El Salvador
  AE: "784", // Emiratos Árabes Unidos
  ER: "232", // Eritrea
  SK: "703", // Eslovaquia
  SI: "705", // Eslovenia
  ES: "724", // España
  US: "840", // Estados Unidos (topojson: United States of America)
  EE: "233", // Estonia
  SZ: "748", // Esuatini (topojson: eSwatini)
  ET: "231", // Etiopía
  PH: "608", // Filipinas
  FI: "246", // Finlandia
  FJ: "242", // Fiyi
  FR: "250", // Francia
  GA: "266", // Gabón
  GM: "270", // Gambia
  GE: "268", // Georgia
  GH: "288", // Ghana
  // GD Granada — sin feature propia en el atlas 110m
  GR: "300", // Grecia
  GT: "320", // Guatemala
  GY: "328", // Guyana
  GN: "324", // Guinea
  GQ: "226", // Guinea Ecuatorial (topojson: Eq. Guinea)
  GW: "624", // Guinea-Bisáu (topojson: Guinea-Bissau)
  HT: "332", // Haití
  HN: "340", // Honduras
  HU: "348", // Hungría
  IN: "356", // India
  ID: "360", // Indonesia
  IQ: "368", // Irak
  IR: "364", // Irán
  IE: "372", // Irlanda
  IS: "352", // Islandia
  SB: "090", // Islas Salomón (topojson: Solomon Is.)
  // MH Islas Marshall — sin feature propia en el atlas 110m
  IL: "376", // Israel
  IT: "380", // Italia
  JM: "388", // Jamaica
  JP: "392", // Japón
  JO: "400", // Jordania
  KE: "404", // Kenia
  KG: "417", // Kirguistán
  // KI Kiribati — sin feature propia en el atlas 110m
  KW: "414", // Kuwait
  LA: "418", // Laos
  LS: "426", // Lesoto
  LV: "428", // Letonia
  LB: "422", // Líbano
  LR: "430", // Liberia
  LY: "434", // Libia
  // LI Liechtenstein — sin feature propia en el atlas 110m
  LT: "440", // Lituania
  LU: "442", // Luxemburgo
  MK: "807", // Macedonia del Norte (topojson: Macedonia)
  MG: "450", // Madagascar
  MY: "458", // Malasia
  MW: "454", // Malaui
  // MV Maldivas — sin feature propia en el atlas 110m
  ML: "466", // Malí
  // MT Malta — sin feature propia en el atlas 110m
  MA: "504", // Marruecos
  // MU Mauricio — sin feature propia en el atlas 110m
  MR: "478", // Mauritania
  MX: "484", // México
  // FM Micronesia — sin feature propia en el atlas 110m
  MD: "498", // Moldavia (topojson: Moldova)
  // MC Mónaco — sin feature propia en el atlas 110m
  MN: "496", // Mongolia
  ME: "499", // Montenegro
  MZ: "508", // Mozambique
  MM: "104", // Myanmar
  NA: "516", // Namibia
  // NR Nauru — sin feature propia en el atlas 110m
  NP: "524", // Nepal
  NI: "558", // Nicaragua
  NE: "562", // Níger
  NG: "566", // Nigeria
  NO: "578", // Noruega
  NZ: "554", // Nueva Zelanda
  OM: "512", // Omán
  NL: "528", // Países Bajos (topojson: Netherlands)
  PK: "586", // Pakistán
  // PW Palaos — sin feature propia en el atlas 110m
  PA: "591", // Panamá
  PG: "598", // Papúa Nueva Guinea
  PY: "600", // Paraguay
  PE: "604", // Perú
  PL: "616", // Polonia
  PT: "620", // Portugal
  GB: "826", // Reino Unido (topojson: United Kingdom)
  CF: "140", // República Centroafricana (topojson: Central African Rep.)
  CZ: "203", // República Checa (topojson: Czechia)
  CG: "178", // República del Congo (topojson: Congo)
  CD: "180", // República Democrática del Congo (topojson: Dem. Rep. Congo)
  DO: "214", // República Dominicana (topojson: Dominican Rep.)
  RW: "646", // Ruanda
  RO: "642", // Rumania
  RU: "643", // Rusia
  // WS Samoa — sin feature propia en el atlas 110m
  // KN San Cristóbal y Nieves — sin feature propia en el atlas 110m
  // SM San Marino — sin feature propia en el atlas 110m
  // VC San Vicente y las Granadinas — sin feature propia en el atlas 110m
  // LC Santa Lucía — sin feature propia en el atlas 110m
  // ST Santo Tomé y Príncipe — sin feature propia en el atlas 110m
  SN: "686", // Senegal
  RS: "688", // Serbia
  // SC Seychelles — sin feature propia en el atlas 110m
  SL: "694", // Sierra Leona
  // SG Singapur — sin feature propia en el atlas 110m
  SY: "760", // Siria
  SO: "706", // Somalia
  LK: "144", // Sri Lanka
  ZA: "710", // Sudáfrica (topojson: South Africa)
  SD: "729", // Sudán
  SS: "728", // Sudán del Sur (topojson: S. Sudan)
  SE: "752", // Suecia
  CH: "756", // Suiza
  SR: "740", // Surinam (topojson: Suriname)
  TH: "764", // Tailandia
  TZ: "834", // Tanzania
  TJ: "762", // Tayikistán
  TL: "626", // Timor Oriental (topojson: Timor-Leste)
  TG: "768", // Togo
  // TO Tonga — sin feature propia en el atlas 110m
  TT: "780", // Trinidad y Tobago
  TN: "788", // Túnez
  TM: "795", // Turkmenistán
  TR: "792", // Turquía
  // TV Tuvalu — sin feature propia en el atlas 110m
  UA: "804", // Ucrania
  UG: "800", // Uganda
  UY: "858", // Uruguay
  UZ: "860", // Uzbekistán
  VU: "548", // Vanuatu
  VE: "862", // Venezuela
  VN: "704", // Vietnam
  YE: "887", // Yemen
  DJ: "262", // Yibuti
  ZM: "894", // Zambia
  ZW: "716", // Zimbabue
};
