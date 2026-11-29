/*
  AreaSelect.jsx — the "Area" list used by every form.

  Areas are grouped under their life area (Study, Career, Making, Life),
  the way the rail's legend groups them. An archived Area only appears if
  the thing being edited already belongs to it (keepId), so editing an
  old task never quietly drops its Area.
*/

import { NativeSelect } from '@/components/ui/native-select'
import { LIFE_AREAS } from '../config.js'

function AreaSelect({ areas, value, onChange, keepId = null, label = 'Area', allowNone = true }) {
  const offered = areas.filter((area) => !area.archived || area.id === keepId)
  const groups = LIFE_AREAS.map((life) => ({
    life: life,
    areas: offered.filter((area) => area.life === life.id),
  })).filter((group) => group.areas.length > 0)

  return (
    <label className="field">
      {label}
      <NativeSelect value={value} onChange={(event) => onChange(event.target.value)}>
        {allowNone && <option value="">No Area</option>}
        {/* <optgroup> draws a heading inside the list for each group. */}
        {groups.map((group) => (
          <optgroup key={group.life.id} label={group.life.name}>
            {group.areas.map((area) => (
              <option key={area.id} value={area.id}>
                {area.name}
                {area.status === 'paused' ? ' (paused)' : ''}
                {area.archived ? ' (archived)' : ''}
              </option>
            ))}
          </optgroup>
        ))}
      </NativeSelect>
    </label>
  )
}

export default AreaSelect
