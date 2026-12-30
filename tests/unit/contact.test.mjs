import assert from 'node:assert/strict'
import test from 'node:test'
import { parseInquiry, topicIds } from '../../src/domain/contact.ts'

const sample = { locale: 'uk', replyTo: '@sample', message: 'Привіт', website: '' }
const parse = (patch) => parseInquiry({ ...sample, ...patch })
test('topic is optional and only the three contact categories are accepted', () => {
  assert.deepEqual(parse({ message: '  Привіт\n', replyTo: '  @sample ' }).value, sample)
  for (const topic of topicIds) assert.equal(parse({ topic }).value.topic, topic)
  for (const patch of [
    { topic: 'other' },
    { locale: 'de' },
    { topic: null },
    { chat: 'x' },
    { website: 'url' },
    { message: 1 },
    { replyTo: ['x'] },
  ])
    assert.equal(parse(patch), undefined)
  for (const body of [null, [], 1, '', {}]) assert.equal(parseInquiry(body), undefined)
})
test('accepts one reachable address and rejects partial addresses', () => {
  for (const replyTo of [
    'example@example.org',
    '@ник',
    '+1 (555) 010-0100',
    'https://t.me/example',
    'linkedin.com/in/example/',
    'Signal: example.12',
  ])
    assert.ok(parse({ replyTo }).value)
  for (const replyTo of [
    '  ',
    'test',
    'example@',
    '@',
    'abc@invalid',
    'abc@.test',
    't.me/',
    '12-34',
    'https://example.org/',
    't.me.example.org/user',
  ])
    assert.ok(parse({ replyTo }).fields.replyTo)
})
test('lengths match HTML UTF-16 limits after trimming', () => {
  const replyTo = 'a'.repeat(168) + '@example.org'
  assert.equal(replyTo.length, 180)
  const message = '🚀'.repeat(250)
  assert.equal(parse({ replyTo, message: ' ' + message + ' ' }).value.message, message)
  assert.ok(parse({ replyTo: 'a' + replyTo }).fields.replyTo)
  for (const text of [message + 'a', ' ', '\t\r\n', '\u200B'])
    assert.ok(parse({ message: text }).fields.message)
  assert.equal(parse({ message: 'Є' }).value.message, 'Є')
})
