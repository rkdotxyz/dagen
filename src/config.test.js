/*
  config.test.js — checks the hand-edited lists in config.js stay valid.
*/

import { describe, expect, test } from 'vitest'
import { GOOGLE_COLORS, DEFAULT_COLOR_ID, TABS, DEFAULT_TAB, getColor } from './config.js'

describe('Google colours', () => {
  test('are the 11 Google allows, numbered 1 to 11', () => {
    expect(GOOGLE_COLORS.map((color) => color.id)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'])
  })

  test('every colour is a six-digit hex value', () => {
    for (const color of GOOGLE_COLORS) expect(color.hex).toMatch(/^#[0-9a-f]{6}$/)
  })

  test('the default exists, and an unknown id gives null', () => {
    expect(getColor(DEFAULT_COLOR_ID).name).toBe('Peacock')
    expect(getColor(7).name).toBe('Peacock')
    expect(getColor('12')).toBeNull()
  })
})

test('the default tab is one of the tabs', () => {
  expect(TABS.some((tab) => tab.id === DEFAULT_TAB)).toBe(true)
})
