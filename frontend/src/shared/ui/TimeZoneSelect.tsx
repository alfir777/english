import { useMemo } from 'react';
import { useLanguage, useUi } from '@/shared/i18n';
import { formatTimeZone, timeZoneOptions } from '@/shared/lib/timeZones';
import { Select } from './Select';

export function TimeZoneSelect({
  value,
  onValueChange,
  ariaLabel,
  className,
}: {
  value: string;
  onValueChange: (timeZone: string) => void;
  ariaLabel: string;
  className?: string;
}) {
  const t = useUi();
  const { language } = useLanguage();
  const zones = useMemo(() => timeZoneOptions(language), [language]);
  const options = useMemo(() => {
    const available = [...zones];
    if (!available.some((option) => option.value === value)) {
      available.push({
        value,
        label: formatTimeZone(value, language),
      });
      available.sort((left, right) => left.label.localeCompare(right.label));
    }
    return available;
  }, [language, value, zones]);

  return (
    <Select
      searchable
      searchPlaceholder={t('Поиск города, часового пояса или UTC')}
      noOptionsLabel={t('Часовой пояс не найден')}
      ariaLabel={ariaLabel}
      value={value}
      onValueChange={onValueChange}
      options={options}
      className={className}
    />
  );
}
