import { useId, useMemo, useState, type Ref } from 'react';
import type { LabZone } from './lab';

const MAX_OPTIONS = 8;

export interface ZoneSearchProps {
  zones: LabZone[];
  selected: Set<number>;
  onToggle: (zoneId: number) => void;
  inputRef?: Ref<HTMLInputElement>;
}

/**
 * Find a zone by name or borough without hunting for it on the map - the lookup task
 * the project document asked for, now as an ARIA combobox: type, arrow to an option,
 * Enter to add it (or take it out again). Quiet zones are listed but can't be added,
 * with the reason, so a search that finds nothing usable still explains itself.
 */
export function ZoneSearch({ zones, selected, onToggle, inputRef }: ZoneSearchProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return zones
      .filter(
        (z) => z.zone.zone.toLowerCase().includes(q) || z.zone.borough.toLowerCase().includes(q),
      )
      .sort(
        (a, b) =>
          Number(b.readable) - Number(a.readable) ||
          Number(b.zone.zone.toLowerCase().startsWith(q)) -
            Number(a.zone.zone.toLowerCase().startsWith(q)) ||
          a.zone.zone.localeCompare(b.zone.zone),
      )
      .slice(0, MAX_OPTIONS);
  }, [zones, query]);

  const choose = (zone: LabZone | undefined) => {
    if (!zone || !zone.readable) return;
    onToggle(zone.zone.zoneId);
    setQuery('');
    setOpen(false);
  };

  const showList = open && options.length > 0;

  return (
    <div className="relative">
      <label htmlFor={`${listId}-input`} className="sr-only">
        Find a zone
      </label>
      <input
        ref={inputRef}
        id={`${listId}-input`}
        type="search"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList ? `${listId}-${active}` : undefined}
        placeholder="Find a zone or borough  ( / )"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setActive((i) => Math.min(i + 1, options.length - 1));
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if (event.key === 'Enter') {
            event.preventDefault();
            choose(options[active]);
          }
          // Keep the page's shortcuts (space to play, arrows to move the clock) out of
          // the text box.
          event.stopPropagation();
        }}
        className="w-full rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-md border border-gray-200 bg-white py-1 text-sm shadow-lg"
        >
          {options.map((zone, i) => {
            const isSelected = selected.has(zone.zone.zoneId);
            return (
              <li
                key={zone.zone.zoneId}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                aria-disabled={!zone.readable}
                // mousedown, not click: the input's blur would close the list first.
                onMouseDown={(event) => {
                  event.preventDefault();
                  choose(zone);
                }}
                onMouseEnter={() => setActive(i)}
                className={`flex items-baseline justify-between gap-3 px-3 py-1.5 ${
                  i === active ? 'bg-gray-100' : ''
                } ${zone.readable ? 'cursor-pointer' : 'cursor-not-allowed text-gray-400'}`}
              >
                <span>
                  {isSelected && <span aria-label="selected">✓ </span>}
                  {zone.zone.zone}
                </span>
                <span className="shrink-0 text-xs text-gray-500">
                  {zone.readable
                    ? isSelected
                      ? `${zone.zone.borough} · remove`
                      : zone.zone.borough
                    : zone.park
                      ? 'parkland, not read'
                      : 'too few trips'}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
