import { useEffect, useState } from 'react';
import { keptUseOf } from '../saved-work';
import { SharedUse } from './shared-use';

/** Someone's use of the app mixed on this page, as they left it. */
export function useKeptUse(pageId: string): SharedUse {
  const [use] = useState(() => new SharedUse(keptUseOf(pageId)));
  useEffect(() => {
    // The Back button can bring this page back just as it was, from before anything done on the next one.
    const comeBack = ({ persisted }: PageTransitionEvent) => { if (persisted) use.recall(); };
    addEventListener('pageshow', comeBack);
    return () => removeEventListener('pageshow', comeBack);
  }, [use]);
  return use;
}
