import { Button } from '../../ui/button'
import { Input } from '../../ui/input'
import { Search, Archive } from 'lucide-react'

export function AppFilters({
  archived,
  setArchived,
  search,
  setSearch,
}: {
  archived: boolean
  setArchived: (value: boolean) => void
  search: string
  setSearch: (value: string) => void
}) {
  return (
    <div className="app-toolbar">
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant={!archived ? 'secondary' : 'ghost'}
          onClick={() => setArchived(false)}
        >
          全部应用
        </Button>
        <Button
          size="sm"
          variant={archived ? 'secondary' : 'ghost'}
          onClick={() => setArchived(true)}
        >
          <Archive />
          已归档
        </Button>
      </div>
      <div className="app-search">
        <Search size={15} />
        <Input
          aria-label="搜索应用"
          placeholder="搜索应用名称…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
    </div>
  )
}
