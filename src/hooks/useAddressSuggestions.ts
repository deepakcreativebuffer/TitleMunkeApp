import {useCallback, useEffect, useRef, useState} from 'react';
import {AddressHit, searchAddresses} from '../api/address.api';

const DEBOUNCE_MS = 300; // same as the web

// PA address autocomplete backed by POST /property-address-suggestion (the
// web's getPropertySuggestion; Algolia is no longer used). Debounces typing,
// drops out-of-order responses and cancels pending work on unmount.
export function useAddressSuggestions() {
  const [suggestions, setSuggestions] = useState<AddressHit[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [loading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reqId = useRef(0); // only the latest query may update the list

  const cancelPending = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    reqId.current++;
    setLoading(false);
  }, []);

  // Call on every keystroke with the input's text.
  const onQueryChange = useCallback(
    (text: string) => {
      cancelPending();
      setShowSuggestions(true);
      if (!text.trim()) {
        setSuggestions([]);
        return;
      }
      timer.current = setTimeout(async () => {
        const id = ++reqId.current;
        setLoading(true);
        const hits = await searchAddresses(text);
        if (id === reqId.current) {
          setSuggestions(hits);
          setLoading(false);
        }
      }, DEBOUNCE_MS);
    },
    [cancelPending],
  );

  // Hide and empty the list (after picking a suggestion, or on reset).
  const clear = useCallback(() => {
    cancelPending();
    setSuggestions([]);
    setShowSuggestions(false);
  }, [cancelPending]);

  useEffect(() => cancelPending, [cancelPending]);

  return {
    suggestions,
    showSuggestions,
    setShowSuggestions,
    loading,
    onQueryChange,
    clear,
  };
}
