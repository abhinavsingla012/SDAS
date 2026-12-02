import { useEffect, useState } from 'react';
import { Field } from '../../design/components/Field.jsx';

const DEBOUNCE_MS = 300;

export function SearchInput({ value, onSearch, ...props }) {
  const [input, setInput] = useState(value);
  const [syncedValue, setSyncedValue] = useState(value);

  if (value !== syncedValue) {
    setSyncedValue(value);
    setInput(value);
  }

  useEffect(() => {
    if (input === value) return undefined;
    const timer = setTimeout(() => onSearch(input), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [input, value, onSearch]);

  return <Field type="search" value={input} onChange={(event) => setInput(event.target.value)} {...props} />;
}
