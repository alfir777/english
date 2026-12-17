import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Session } from '@/entities/session';
import { mutate } from '@/shared/api';
import { useUi } from '@/shared/i18n';

export function useStudentAction(session: Session) {
  const t = useUi();
  const query = useQueryClient();
  const [problem, setProblem] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function run<T>(
    path: string,
    data: object = {},
    method = 'POST',
  ): Promise<T | null> {
    setBusy(true);
    setProblem('');
    setMessage('');
    try {
      const result = await mutate<T & { message?: string }>(
        path,
        session.csrf,
        data,
        method,
      );
      await query.invalidateQueries({ queryKey: ['students'] });
      await query.invalidateQueries({ queryKey: ['teacher'] });
      await query.invalidateQueries({ queryKey: ['connections'] });
      setMessage(result.message || t('Сохранено'));
      return result;
    } catch (cause) {
      setProblem((cause as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { run, problem, message, busy, setProblem, setMessage };
}
