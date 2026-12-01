import { useCallback, useState, type Dispatch, type SetStateAction } from 'react';

// A request owns its result. A new key exposes the initial value immediately,
// without resetting state in an effect or displaying the previous request's data.
export default function useRequestState<T>(key: string | number, initialValue: T): [T, Dispatch<SetStateAction<T>>] {
  const [initial] = useState(() => initialValue);
  const [stored, setStored] = useState(() => ({ key, value: initial }));
  const setValue = useCallback<Dispatch<SetStateAction<T>>>((action) => {
    setStored((previous) => ({
      key,
      value: typeof action === 'function'
        ? (action as (value: T) => T)(previous.key === key ? previous.value : initial)
        : action,
    }));
  }, [key, initial]);
  return [stored.key === key ? stored.value : initial, setValue];
}
