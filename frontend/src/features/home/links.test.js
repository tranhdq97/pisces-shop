import { expect, it } from 'vitest'
import { facebookHref, telHref, youtubeEmbedUrl, zaloChatUrl } from './links'

it('builds a Zalo link from any way of writing the number', () => {
  for (const phone of ['0912 345 678', '+84 912 345 678', '84912345678', '912345678']) {
    expect(zaloChatUrl({ social_zalo_phone: phone })).toBe('https://zalo.me/84912345678')
  }
  expect(zaloChatUrl({ contact_phone: '0912345678' })).toBe('https://zalo.me/84912345678')
  expect(zaloChatUrl({})).toBeNull()
})

it('builds the other links', () => {
  expect(telHref('(0912) 345-678')).toBe('tel:0912345678')
  expect(facebookHref('facebook.com/pisces')).toBe('https://facebook.com/pisces')
  expect(youtubeEmbedUrl('https://youtu.be/abc?t=3')).toBe('https://www.youtube.com/embed/abc')
  expect(youtubeEmbedUrl('not a url')).toBeNull()
})
