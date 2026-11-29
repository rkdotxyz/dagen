/*
  colors.js — which colour a thing is drawn in.

  A task, a time entry or a block that belongs to an Area takes that
  Area's life-area colour, so it matches the legend in the rail. One with
  no Area falls back to its category's colour. (Google Calendar always
  uses the category: see config.js.)
*/

import { getCategory, getLifeArea } from '../config.js'
import { findArea } from './areas.js'

export function areaColor(area) {
  return getLifeArea(area.life).hex
}

// item: anything with areaId and categoryId (a task, an entry, a timer).
export function itemColor(item, areas) {
  const area = item.areaId ? findArea(areas, item.areaId) : null
  return area ? areaColor(area) : getCategory(item.categoryId).hex
}
