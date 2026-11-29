/*
  AreaSelect.jsx — the "Area" list used by every form.

  Top-level Areas, each followed by its sub-areas ("KTH › DM2601"), the
  way the Areas canvas arranges them. An archived Area only appears if
  the thing being edited already belongs to it (keepId), so editing an
  old task never quietly drops its Area.
*/

import { NativeSelect } from '@/components/ui/native-select'
import { areaPath, areaTree, findArea } from '../lib/areas.js'

function AreaSelect({ areas, value, onChange, keepId = null, label = 'Area', allowNone = true }) {
  const kept = keepId ? findArea(areas, keepId) : null
  const offered = [...areaTree(areas), ...(kept?.archived ? [kept] : [])]

  return (
    <label className="field">
      {label}
      <NativeSelect value={value} onChange={(event) => onChange(event.target.value)}>
        {allowNone && <option value="">No Area</option>}
        {offered.map((area) => (
          <option key={area.id} value={area.id}>
            {areaPath(areas, area)}
            {area.status === 'paused' && !area.parentId ? ' (paused)' : ''}
            {area.archived ? ' (archived)' : ''}
          </option>
        ))}
      </NativeSelect>
    </label>
  )
}

export default AreaSelect
