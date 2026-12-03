/**
 * The signed-in member's plans: their base plan and their what-ifs, newest
 * first, from the store (the `plans` table). Every screen reads plans here.
 */
import { useMemo } from 'react';

import { useStore } from './store';
import type { Plan } from './types';

export function usePlans() {
  const { me, db } = useStore();
  return useMemo(() => {
    const mine = me ? db.plans.filter((p) => p.memberId === me.id) : [];
    const base: Plan | undefined = mine.filter((p) => p.kind === 'base').sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
    const whatIfs = mine.filter((p) => p.kind === 'whatif').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { base, whatIfs, all: mine };
  }, [me, db.plans]);
}
