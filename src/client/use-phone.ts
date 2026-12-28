import { useSyncExternalStore } from 'react';

const PHONE = '(max-width: 700px)';
const follow = (changed: () => void) => {
  const query = matchMedia(PHONE);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
};
export const usePhone = (): boolean => useSyncExternalStore(follow, () => matchMedia(PHONE).matches);
