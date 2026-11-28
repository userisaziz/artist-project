import { useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { createSearchParams, useNavigate } from 'react-router'
import { Search } from 'lucide-react'
import { PATHS } from '@/lib/paths'
import { useDebouncedValue } from '@/lib/use-debounced-value'
import { optionId } from './global-search-option-id'
import { GlobalSearchResults } from './global-search-results'

const MIN_QUERY = 2
const DEBOUNCE_MS = 250

/**
 * The top bar's search box: as you type it shows bookings, artists and customers that match, grouped. Arrow keys
 * move through the hits, Enter opens the highlighted one (or, with none highlighted, Bookings filtered by the query),
 * Escape closes the list.
 */
export function GlobalSearch() {
  const navigate = useNavigate()
  const listId = useId()
  const listRef = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const debounced = useDebouncedValue(query.trim(), DEBOUNCE_MS)
  const showing = open && debounced.length >= MIN_QUERY

  const optionCount = () => listRef.current?.querySelectorAll('[role="option"]').length ?? 0
  const close = () => { setOpen(false); setActive(-1) }
  const picked = () => { close(); setQuery('') }

  const search = (e: FormEvent) => {
    e.preventDefault()
    if (showing && active >= 0) {
      document.getElementById(optionId(listId, active))?.click()
      return
    }
    const q = query.trim()
    if (!q) return
    close()
    navigate({ pathname: PATHS.bookings, search: createSearchParams({ q }).toString() })
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') { close(); return }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    setOpen(true)
    const n = optionCount()
    if (n === 0) return
    setActive((i) => (e.key === 'ArrowDown' ? (i + 1) % n : (i <= 0 ? n : i) - 1))
  }

  return (
    <form
      role="search"
      onSubmit={search}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) close() }}
      className="relative flex h-[38px] min-w-0 flex-1 items-center md:w-[360px] md:flex-none gap-2 rounded-xl border border-line bg-halo px-3 focus-within:ring-[3px] focus-within:ring-accent"
    >
      <Search aria-hidden className="size-3.5 text-primary" strokeWidth={2.5} />
      <input
        type="search"
        role="combobox"
        aria-label="Search bookings, artists and customers"
        aria-expanded={showing}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showing && active >= 0 ? optionId(listId, active) : undefined}
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(-1) }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder="Search bookings, artists, customers"
        className="h-full flex-1 bg-transparent text-[13px] text-foreground outline-none placeholder:text-faint"
      />
      {showing && (
        <div ref={listRef} className="contents">
          <GlobalSearchResults listId={listId} query={debounced} active={active} onPick={picked} />
        </div>
      )}
    </form>
  )
}
