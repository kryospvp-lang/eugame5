import type { CountryStatic, IdeologyType, ScenarioId } from '../types.ts';

export interface ScenarioCountryOverride {
  name?: string;
  leader?: string;
  ideology?: IdeologyType;
  color?: string;
  capitalProvinceId?: string;
  flagColors?: string[];
  flagLayout?: CountryStatic['flagLayout'];
  flagSymbol?: string;
}

export interface ScenarioConfig {
  id: ScenarioId;
  name: string;
  subtitle?: string;
  description: string;
  startDate: string;
  startYear: number;
  startMonthIndex: number; // 0-indexed (0 = Ocak, 8 = Eylül)
  startDayOfMonth: number;
  provinceOwnerOverrides: Record<string, string>; // provinceId -> countryId
  provinceNameOverrides?: Record<string, string>; // provinceId -> localized modern/historical name
  ideologyOverrides: Record<string, IdeologyType>;
  countryOverrides?: Record<string, ScenarioCountryOverride>;
  initialAlliances: [string, string][];
  initialWars: [string, string][];
}

export const SCENARIOS: Record<ScenarioId, ScenarioConfig> = {
  '1939_alt': {
    id: '1939_alt',
    name: '1 Eylül 1939 — Alternatif Tarih (Tüm Devletler Özgür)',
    description:
      'Avrupa, Türkiye, Kafkasya, Orta Doğu, Arap Yarımadası ve Kuzey Afrika’daki tüm ülkeler bağımsız ve oynanabilir durumdadır.',
    startDate: '1 Eylül 1939',
    startYear: 1939,
    startMonthIndex: 8,
    startDayOfMonth: 1,
    provinceOwnerOverrides: {},
    ideologyOverrides: {},
    initialAlliances: [
      ['UK', 'FRA'],
      ['UK', 'POL'],
    ],
    initialWars: [],
  },
  '1939_hist': {
    id: '1939_hist',
    name: '1 Eylül 1939 — Tarihsel Bloklar',
    description:
      '1939 tarihi bloklarına yakın sahiplik düzeni: Avusturya/Çekya Almanya kontrolünde, Kafkasya/Ukrayna/Belarus Sovyetler Birliği’nde, Kuzey Afrika’da Fransız/İtalyan etkileri.',
    startDate: '1 Eylül 1939',
    startYear: 1939,
    startMonthIndex: 8,
    startDayOfMonth: 1,
    provinceOwnerOverrides: {
      aus_vienna: 'GER',
      aus_innsbruck: 'GER',
      cze_prague: 'GER',
      cze_brno: 'GER',
      blr_minsk: 'RUS',
      blr_gomel: 'RUS',
      ukr_kyiv: 'RUS',
      ukr_kharkiv: 'RUS',
      ukr_odessa: 'RUS',
      ukr_lviv: 'RUS',
      ukr_crimea: 'RUS',
      geo_tbilisi: 'RUS',
      arm_yerevan: 'RUS',
      aze_baku: 'RUS',
      lby_tripoli: 'ITA',
      lby_benghazi: 'ITA',
      alb_tirana: 'ITA',
      alg_algiers: 'FRA',
      alg_oran: 'FRA',
      alg_tamanrasset: 'FRA',
      tun_tunis: 'FRA',
      syr_damascus: 'FRA',
      syr_aleppo: 'FRA',
      leb_beirut: 'FRA',
      egy_cairo: 'UK',
      egy_alexandria: 'UK',
      egy_aswan: 'UK',
      pal_jerusalem: 'UK',
      jor_amman: 'UK',
    },
    ideologyOverrides: {
      GER: 'fascism',
      ITA: 'fascism',
      RUS: 'communism',
    },
    initialAlliances: [
      ['UK', 'FRA'],
      ['UK', 'POL'],
      ['GER', 'ITA'],
    ],
    initialWars: [['GER', 'POL']],
  },
  modern_2025: {
    id: 'modern_2025',
    name: '1 Ocak 2025 — Güncel Dünya Senaryosu',
    description:
      '2025 güncel sınırları (Kaliningrad Rusya’da, tüm Baltık/Kafkasya/Orta Asya cumhuriyetleri bağımsız), modern ülke bayrakları, güncel devlet başkanları ve modern küresel ittifak dengeleri.',
    startDate: '1 Ocak 2025',
    startYear: 2025,
    startMonthIndex: 0,
    startDayOfMonth: 1,
    provinceOwnerOverrides: {
      ger_konigsberg: 'RUS',
      pol_lwow: 'BLR',
    },
    provinceNameOverrides: {
      ger_konigsberg: 'Kaliningrad',
      pol_lwow: 'Brest',
      pol_danzig: 'Gdansk',
      rus_leningrad: 'Sankt-Peterburg',
      rus_stalingrad: 'Volgograd',
      rus_ufa: 'Yekaterinburg / Ural',
      chn_nanking: 'Nanjing',
      chn_beijing: 'Pekin',
      idn_batavia: 'Cakarta',
      kaz_astana: 'Astana',
      tha_rangoon: 'Yangon',
      ind_bombay: 'Mumbai',
      ind_calcutta: 'Kalküta',
      ind_madras: 'Chennai',
    },
    ideologyOverrides: {
      GER: 'democracy',
      ITA: 'democracy',
      ESP: 'democracy',
      POR: 'democracy',
      AUS: 'democracy',
      SLO_SK: 'democracy',
      HUN: 'democracy',
      ROM: 'democracy',
      BUL: 'democracy',
      SER: 'democracy',
      GRE: 'democracy',
      ALB: 'democracy',
      MNE: 'democracy',
      TUR: 'democracy',
      AZE: 'democracy',
      ARM: 'democracy',
      GEO: 'democracy',
      UKR: 'democracy',
      BLR: 'monarchy',
      RUS: 'monarchy',
      KAZ: 'democracy',
      UZB: 'democracy',
      TKM: 'monarchy',
      KGZ: 'democracy',
      JPN: 'democracy',
      CHN: 'communism',
      VNM: 'communism',
      CUB: 'communism',
      TUN: 'democracy',
      IRQ: 'democracy',
      EGY: 'democracy',
      LBY: 'democracy',
      SYR: 'democracy',
      ANG: 'democracy',
      AFG: 'monarchy',
    },
    countryOverrides: {
      GER: {
        name: 'Almanya',
        leader: 'Friedrich Merz',
        ideology: 'democracy',
        color: '#57606F',
        flagColors: ['#111827', '#DC2626', '#FACC15'],
        flagLayout: 'horizontal',
        flagSymbol: undefined,
      },
      UK: {
        name: 'Birleşik Krallık',
        leader: 'Keir Starmer',
        ideology: 'democracy',
      },
      FRA: {
        name: 'Fransa',
        leader: 'Emmanuel Macron',
        ideology: 'democracy',
      },
      ITA: {
        name: 'İtalya',
        leader: 'Giorgia Meloni',
        ideology: 'democracy',
      },
      RUS: {
        name: 'Rusya Federasyonu',
        leader: 'Vladimir Putin',
        ideology: 'monarchy',
        color: '#4E7559',
        flagColors: ['#FFFFFF', '#1D4ED8', '#DC2626'],
        flagLayout: 'horizontal',
        flagSymbol: undefined,
      },
      POL: {
        name: 'Polonya',
        leader: 'Donald Tusk',
        ideology: 'democracy',
      },
      ESP: {
        name: 'İspanya',
        leader: 'Pedro Sánchez',
        ideology: 'democracy',
      },
      POR: {
        name: 'Portekiz',
        leader: 'Luís Montenegro',
        ideology: 'democracy',
      },
      NOR: {
        name: 'Norveç',
        leader: 'Jonas Gahr Støre',
        ideology: 'democracy',
      },
      SWE: {
        name: 'İsveç',
        leader: 'Ulf Kristersson',
        ideology: 'democracy',
      },
      FIN: {
        name: 'Finlandiya',
        leader: 'Alexander Stubb',
        ideology: 'democracy',
      },
      DEN: {
        name: 'Danimarka',
        leader: 'Mette Frederiksen',
        ideology: 'democracy',
      },
      NED: {
        name: 'Hollanda',
        leader: 'Dick Schoof',
        ideology: 'democracy',
      },
      BEL: {
        name: 'Belçika',
        leader: 'Bart De Wever',
        ideology: 'democracy',
      },
      LUX: {
        name: 'Lüksemburg',
        leader: 'Luc Frieden',
        ideology: 'democracy',
      },
      SWI: {
        name: 'İsviçre',
        leader: 'Karin Keller-Sutter',
        ideology: 'democracy',
      },
      AUS: {
        name: 'Avusturya',
        leader: 'Christian Stocker',
        ideology: 'democracy',
      },
      CZE: {
        name: 'Çekya',
        leader: 'Petr Pavel',
        ideology: 'democracy',
      },
      SLO_SK: {
        name: 'Slovakya',
        leader: 'Robert Fico',
        ideology: 'democracy',
      },
      HUN: {
        name: 'Macaristan',
        leader: 'Viktor Orbán',
        ideology: 'democracy',
      },
      ROM: {
        name: 'Romanya',
        leader: 'Ilie Bolojan',
        ideology: 'democracy',
      },
      BUL: {
        name: 'Bulgaristan',
        leader: 'Rosen Jelyazkov',
        ideology: 'democracy',
      },
      SER: {
        name: 'Sırbistan',
        leader: 'Aleksandar Vučić',
        ideology: 'democracy',
        flagColors: ['#DC2626', '#1D4ED8', '#FFFFFF'],
        flagLayout: 'horizontal',
      },
      CRO: {
        name: 'Hırvatistan',
        leader: 'Andrej Plenković',
        ideology: 'democracy',
      },
      BOS: {
        name: 'Bosna-Hersek',
        leader: 'Başkanlık Konseyi',
        ideology: 'democracy',
      },
      SLV: {
        name: 'Slovenya',
        leader: 'Robert Golob',
        ideology: 'democracy',
      },
      MNE: {
        name: 'Karadağ',
        leader: 'Jakov Milatović',
        ideology: 'democracy',
      },
      KOS: {
        name: 'Kosova',
        leader: 'Albin Kurti',
        ideology: 'democracy',
      },
      MKD: {
        name: 'Kuzey Makedonya',
        leader: 'Hristijan Mickoski',
        ideology: 'democracy',
      },
      GRE: {
        name: 'Yunanistan',
        leader: 'Kiryakos Miçotakis',
        ideology: 'democracy',
      },
      ALB: {
        name: 'Arnavutluk',
        leader: 'Edi Rama',
        ideology: 'democracy',
      },
      IRE: {
        name: 'İrlanda',
        leader: 'Micheál Martin',
        ideology: 'democracy',
      },
      ICE: {
        name: 'İzlanda',
        leader: 'Kristrún Frostadóttir',
        ideology: 'democracy',
      },
      EST: {
        name: 'Estonya',
        leader: 'Kristen Michal',
        ideology: 'democracy',
      },
      LAT: {
        name: 'Letonya',
        leader: 'Evika Siliņa',
        ideology: 'democracy',
      },
      LIT: {
        name: 'Litvanya',
        leader: 'Gitanas Nausėda',
        ideology: 'democracy',
      },
      MOL: {
        name: 'Moldova',
        leader: 'Maia Sandu',
        ideology: 'democracy',
      },
      BLR: {
        name: 'Belarus',
        leader: 'Aleksandr Lukaşenko',
        ideology: 'monarchy',
      },
      UKR: {
        name: 'Ukrayna',
        leader: 'Volodimir Zelenski',
        ideology: 'democracy',
      },
      MLT: {
        name: 'Malta',
        leader: 'Robert Abela',
        ideology: 'democracy',
      },
      CYP: {
        name: 'Kıbrıs Cumhuriyeti',
        leader: 'Nikos Hristodulidis',
        ideology: 'democracy',
      },
      TUR: {
        name: 'Türkiye',
        leader: 'Recep Tayyip Erdoğan',
        ideology: 'democracy',
      },
      AZE: {
        name: 'Azerbaycan',
        leader: 'İlham Aliyev',
        ideology: 'democracy',
      },
      ARM: {
        name: 'Ermenistan',
        leader: 'Nikol Paşinyan',
        ideology: 'democracy',
      },
      GEO: {
        name: 'Gürcistan',
        leader: 'İrakli Kobahidze',
        ideology: 'democracy',
      },
      IRN: {
        name: 'İran',
        leader: 'Mesud Pezeşkiyan',
        ideology: 'monarchy',
      },
      IRQ: {
        name: 'Irak',
        leader: 'Muhammed Şiya es-Sudani',
        ideology: 'democracy',
        flagColors: ['#DC2626', '#FFFFFF', '#111827'],
      },
      SYR: {
        name: 'Suriye',
        leader: 'Ahmed eş-Şara',
        ideology: 'democracy',
      },
      LEB: {
        name: 'Lübnan',
        leader: 'Joseph Avn',
        ideology: 'democracy',
      },
      JOR: {
        name: 'Ürdün',
        leader: 'II. Abdullah',
        ideology: 'monarchy',
      },
      PAL: {
        name: 'İsrail / Filistin',
        leader: 'Bölgesel Yönetim',
        ideology: 'democracy',
        flagColors: ['#FFFFFF', '#1D4ED8', '#FFFFFF'],
      },
      SAU: {
        name: 'Suudi Arabistan',
        leader: 'Selman bin Abdülaziz',
        ideology: 'monarchy',
      },
      YEM: {
        name: 'Yemen',
        leader: 'Başkanlık Konseyi',
        ideology: 'monarchy',
      },
      OMA: {
        name: 'Umman',
        leader: 'Heysem bin Tarık',
        ideology: 'monarchy',
      },
      UAE: {
        name: 'Birleşik Arap Emirlikleri',
        leader: 'Muhammed bin Zayid',
        ideology: 'monarchy',
      },
      QAT: {
        name: 'Katar',
        leader: 'Temim bin Hamed',
        ideology: 'monarchy',
      },
      BHR: {
        name: 'Bahreyn',
        leader: 'Hamed bin İsa',
        ideology: 'monarchy',
      },
      KUW: {
        name: 'Kuveyt',
        leader: 'Meşal el-Ahmed',
        ideology: 'monarchy',
      },
      EGY: {
        name: 'Mısır',
        leader: 'Abdülfettah es-Sisi',
        ideology: 'democracy',
        flagColors: ['#DC2626', '#FFFFFF', '#111827'],
        flagLayout: 'horizontal',
      },
      LBY: {
        name: 'Libya',
        leader: 'Muhammed el-Menfi',
        ideology: 'democracy',
      },
      TUN: {
        name: 'Tunus',
        leader: 'Kays Said',
        ideology: 'democracy',
      },
      ALG: {
        name: 'Cezayir',
        leader: 'Abdülmecid Tebbun',
        ideology: 'democracy',
      },
      MOR: {
        name: 'Fas',
        leader: 'VI. Muhammed',
        ideology: 'monarchy',
      },
      USA: {
        name: 'Amerika Birleşik Devletleri',
        leader: 'Donald Trump',
        ideology: 'democracy',
      },
      CAN: {
        name: 'Kanada',
        leader: 'Mark Carney',
        ideology: 'democracy',
      },
      MEX: {
        name: 'Meksika',
        leader: 'Claudia Sheinbaum',
        ideology: 'democracy',
      },
      CUB: {
        name: 'Küba',
        leader: 'Miguel Díaz-Canel',
        ideology: 'communism',
      },
      BRA: {
        name: 'Brezilya',
        leader: 'Luiz Inácio Lula da Silva',
        ideology: 'democracy',
      },
      ARG: {
        name: 'Arjantin',
        leader: 'Javier Milei',
        ideology: 'democracy',
      },
      CHL: {
        name: 'Şili',
        leader: 'Gabriel Boric',
        ideology: 'democracy',
      },
      COL: {
        name: 'Kolombiya',
        leader: 'Gustavo Petro',
        ideology: 'democracy',
      },
      PER: {
        name: 'Peru',
        leader: 'Dina Boluarte',
        ideology: 'democracy',
      },
      VEN: {
        name: 'Venezuela',
        leader: 'Nicolás Maduro',
        ideology: 'monarchy',
      },
      JPN: {
        name: 'Japonya',
        leader: 'Şigeru İşiba',
        ideology: 'democracy',
        color: '#C76D77',
        flagColors: ['#FFFFFF', '#DC2626'],
        flagLayout: 'eagle',
      },
      CHN: {
        name: 'Çin Halk Cumhuriyeti',
        leader: 'Şi Cinping',
        ideology: 'communism',
        capitalProvinceId: 'chn_beijing',
        color: '#B5483F',
        flagColors: ['#DC2626', '#FACC15'],
        flagLayout: 'canton',
      },
      IND: {
        name: 'Hindistan',
        leader: 'Narendra Modi',
        ideology: 'democracy',
      },
      AFG: {
        name: 'Afganistan',
        leader: 'Kâbil Yönetimi',
        ideology: 'monarchy',
      },
      KAZ: {
        name: 'Kazakistan',
        leader: 'Kasım-Cömert Tokayev',
        ideology: 'democracy',
        capitalProvinceId: 'kaz_astana',
      },
      UZB: {
        name: 'Özbekistan',
        leader: 'Şevket Mirziyoyev',
        ideology: 'democracy',
      },
      TKM: {
        name: 'Türkmenistan',
        leader: 'Serdar Berdimuhamedov',
        ideology: 'monarchy',
      },
      KGZ: {
        name: 'Kırgızistan',
        leader: 'Sadır Caparov',
        ideology: 'democracy',
      },
      MON: {
        name: 'Moğolistan',
        leader: 'Ukhnaagiin Khürelsükh',
        ideology: 'democracy',
      },
      KOR: {
        name: 'Güney Kore',
        leader: 'Seul Hükûmeti',
        ideology: 'democracy',
      },
      THA: {
        name: 'Tayland',
        leader: 'Paetongtarn Shinawatra',
        ideology: 'monarchy',
      },
      VNM: {
        name: 'Vietnam',
        leader: 'Tô Lâm',
        ideology: 'communism',
      },
      IDN: {
        name: 'Endonezya',
        leader: 'Prabowo Subianto',
        ideology: 'democracy',
      },
      PHL: {
        name: 'Filipinler',
        leader: 'Ferdinand Marcos Jr.',
        ideology: 'democracy',
      },
      AST: {
        name: 'Avustralya',
        leader: 'Anthony Albanese',
        ideology: 'democracy',
      },
      NZL: {
        name: 'Yeni Zelanda',
        leader: 'Christopher Luxon',
        ideology: 'democracy',
      },
      ZAF: {
        name: 'Güney Afrika',
        leader: 'Cyril Ramaphosa',
        ideology: 'democracy',
      },
      ETH: {
        name: 'Etiyopya',
        leader: 'Abiy Ahmed',
        ideology: 'democracy',
      },
      SDN: {
        name: 'Sudan',
        leader: 'Abdülfettah el-Burhan',
        ideology: 'monarchy',
      },
      NGA: {
        name: 'Nijerya',
        leader: 'Bola Tinubu',
        ideology: 'democracy',
      },
      COG: {
        name: 'Kongo DC',
        leader: 'Félix Tshisekedi',
        ideology: 'democracy',
      },
      KEN: {
        name: 'Kenya',
        leader: 'William Ruto',
        ideology: 'democracy',
      },
      ANG: {
        name: 'Angola',
        leader: 'João Lourenço',
        ideology: 'democracy',
      },
      MDG: {
        name: 'Madagaskar',
        leader: 'Andry Rajoelina',
        ideology: 'democracy',
      },
    },
    initialAlliances: [
      ['USA', 'UK'],
      ['USA', 'CAN'],
      ['UK', 'FRA'],
      ['FRA', 'GER'],
      ['GER', 'POL'],
      ['TUR', 'AZE'],
      ['RUS', 'BLR'],
      ['KAZ', 'UZB'],
      ['USA', 'JPN'],
      ['USA', 'KOR'],
      ['AST', 'NZL'],
    ],
    initialWars: [['RUS', 'UKR']],
  },
};
