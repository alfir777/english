import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { mutate, type ApiMessage } from '@/shared/api';
import type { Session } from '@/entities/session';
import type { Learner } from '@/entities/learner';

export function useParentProfiles(session: Session) {
  const query = useQueryClient();
  const [problem, setProblem] = useState('');
  const [message, setMessage] = useState('');

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblem('');
    const form = event.currentTarget;
    const raw = Object.fromEntries(new FormData(form));
    try {
      const result = await mutate<ApiMessage>('/children', session.csrf, {
        ...raw,
        parent_confirmed: raw.parent_confirmed === 'yes',
      });
      form.reset();
      await query.invalidateQueries({ queryKey: ['parent'] });
      setMessage(result.message);
      return true;
    } catch (cause) {
      setProblem((cause as Error).message);
      return false;
    }
  }

  async function changePassword(
    event: FormEvent<HTMLFormElement>,
    child: Learner,
  ) {
    event.preventDefault();
    setProblem('');
    const form = event.currentTarget;
    try {
      const result = await mutate<ApiMessage>(
        `/children/${child.id}/password`,
        session.csrf,
        { password: String(new FormData(form).get('password') || '') },
        'PATCH',
      );
      form.reset();
      setMessage(`${child.name}: ${result.message}`);
      return true;
    } catch (cause) {
      setProblem((cause as Error).message);
      return false;
    }
  }

  return { add, changePassword, problem, message };
}
