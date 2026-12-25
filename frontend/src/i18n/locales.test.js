import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import en from './locales/en'
import vi from './locales/vi'

const SRC = resolve(import.meta.dirname, '..')
const read = (dir, ext) =>
  readdirSync(dir, { recursive: true })
    .filter((f) => ext.test(f) && !f.includes('locales') && !f.includes('.test.'))
    .map((f) => readFileSync(join(dir, f), 'utf8'))
    .join('\n')

const source = read(SRC, /\.jsx?$/)
const backend = read(resolve(SRC, '../../app'), /\.py$/)
const matches = (text, pattern) => [...new Set([...text.matchAll(pattern)].map((m) => m[1]))]

/** Prefixes of keys built at run time, e.g. t(`payroll.status_${status}`). */
const dynamic = matches(source, /`([a-z_]+\.[a-z_]*)\$\{/g)

describe('translations', () => {
  it('have the same keys in both languages', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(vi).sort())
  })
  it('use the same placeholders in both languages', () => {
    const names = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join()
    expect(Object.keys(vi).filter((k) => names(vi[k]) !== names(en[k]))).toEqual([])
  })
  it('cover every key passed to t()', () => {
    expect(matches(source, /\bt\(\s*'([a-z_]+\.[^']+)'/g).filter((k) => !(k in vi))).toEqual([])
  })
  it('cover every error code the API can answer with', () => {
    const codes = matches(backend, /\bcode="([a-z_]+)"/g)
    expect(codes.length).toBeGreaterThan(50)
    expect(codes.filter((c) => !(`errors.${c}` in vi))).toEqual([])
  })
  it('are all used', () => {
    const used = (key) => source.includes(`'${key}'`) || dynamic.some((p) => key.startsWith(p))
    expect(Object.keys(vi).filter((k) => !used(k))).toEqual([])
  })
})
