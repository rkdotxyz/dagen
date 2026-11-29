/*
  colors.js — which colour a thing is drawn in.

  A task or a block that belongs to an Area takes that Area's colour (a
  sub-area's own, or its parent's), the same colour it has in Google
  Calendar. Anything with no Area is a quiet grey.
*/

import { findArea, hexOf } from './areas.js'

export function areaColor(area, areas = []) {
  return hexOf(areas, area)
}

// item: anything with an areaId (a task, a rule, a block from Google).
export function itemColor(item, areas) {
  const area = item.areaId ? findArea(areas, item.areaId) : null
  return hexOf(areas, area)
}
