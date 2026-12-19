export type TimeZoneOption = {
  value: string;
  label: string;
};

const cityNames: Record<string, { ru: string; en: string }> = {
  'Asia/Almaty': { ru: 'Алматы', en: 'Almaty' },
  'Asia/Aqtau': { ru: 'Актау', en: 'Aktau' },
  'Asia/Bishkek': { ru: 'Бишкек', en: 'Bishkek' },
  'Asia/Dubai': { ru: 'Дубай', en: 'Dubai' },
  'Asia/Krasnoyarsk': { ru: 'Красноярск', en: 'Krasnoyarsk' },
  'Asia/Novosibirsk': { ru: 'Новосибирск', en: 'Novosibirsk' },
  'Asia/Tashkent': { ru: 'Ташкент', en: 'Tashkent' },
  'Asia/Tokyo': { ru: 'Токио', en: 'Tokyo' },
  'Asia/Vladivostok': { ru: 'Владивосток', en: 'Vladivostok' },
  'Asia/Yekaterinburg': { ru: 'Екатеринбург', en: 'Yekaterinburg' },
  'Australia/Brisbane': { ru: 'Брисбен', en: 'Brisbane' },
  'Australia/Melbourne': { ru: 'Мельбурн', en: 'Melbourne' },
  'Australia/Sydney': { ru: 'Сидней', en: 'Sydney' },
  'Europe/Berlin': { ru: 'Берлин', en: 'Berlin' },
  'Europe/Istanbul': { ru: 'Стамбул', en: 'Istanbul' },
  'Europe/London': { ru: 'Лондон', en: 'London' },
  'Europe/Moscow': { ru: 'Москва', en: 'Moscow' },
  'Europe/Paris': { ru: 'Париж', en: 'Paris' },
  'Europe/Rome': { ru: 'Рим', en: 'Rome' },
  'Europe/Warsaw': { ru: 'Варшава', en: 'Warsaw' },
  'America/Chicago': { ru: 'Чикаго', en: 'Chicago' },
  'America/Denver': { ru: 'Денвер', en: 'Denver' },
  'America/Los_Angeles': { ru: 'Лос-Анджелес', en: 'Los Angeles' },
  'America/New_York': { ru: 'Нью-Йорк', en: 'New York' },
  'America/Toronto': { ru: 'Торонто', en: 'Toronto' },
};

function supportedTimeZones(): string[] {
  const intl = Intl as typeof Intl & {
    supportedValuesOf?: (key: string) => string[];
  };
  const values = intl.supportedValuesOf?.('timeZone') ?? [
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'America/New_York',
    'Asia/Almaty',
    'Asia/Dubai',
    'Asia/Tashkent',
    'Asia/Tokyo',
    'Asia/Yekaterinburg',
    'Australia/Sydney',
    'Europe/Berlin',
    'Europe/London',
    'Europe/Moscow',
    'Europe/Paris',
    'UTC',
  ];
  return [...new Set(['UTC', ...values])].sort((left, right) =>
    left.localeCompare(right),
  );
}

function offsetAt(timeZone: string, instant: Date): string {
  const part = new Intl.DateTimeFormat('en', {
    timeZone,
    timeZoneName: 'longOffset',
  })
    .formatToParts(instant)
    .find((item) => item.type === 'timeZoneName')?.value;
  const offset = part?.replace(/^GMT/, 'UTC') ?? 'UTC+00:00';
  return offset === 'GMT' || offset === 'UTC' ? 'UTC+00:00' : offset;
}

function cityName(
  timeZone: string,
  language: string,
  instant = new Date(),
): string {
  if (timeZone === 'UTC') return language === 'ru' ? 'Всемирное время' : 'UTC';
  const localized = cityNames[timeZone];
  if (localized) return localized[language === 'ru' ? 'ru' : 'en'];
  const zoneLabel = new Intl.DateTimeFormat(
    language === 'ru' ? 'ru-RU' : 'en-US',
    {
      timeZone,
      timeZoneName: 'longGeneric',
      hour: 'numeric',
    },
  )
    .formatToParts(instant)
    .find((part) => part.type === 'timeZoneName')?.value;
  if (zoneLabel && !/^(?:GMT|UTC)/.test(zoneLabel)) return zoneLabel;
  const city = timeZone.split('/').at(-1) ?? timeZone;
  return city.replaceAll('_', ' ').replaceAll('-', ' ');
}

export function timeZoneOptions(
  language: string,
  instant = new Date(),
): TimeZoneOption[] {
  return supportedTimeZones().map((timeZone) => ({
    value: timeZone,
    label: `(${offsetAt(timeZone, instant)}) ${cityName(timeZone, language, instant)}`,
  }));
}

export function formatTimeZone(
  timeZone: string,
  language: string,
  instant = new Date(),
): string {
  const city = cityName(timeZone, language, instant);
  return `(${offsetAt(timeZone, instant)}) ${city}`;
}
