import test from 'node:test';
import assert from 'node:assert/strict';
import { planSms } from '../packages/sms-core/src/segments.ts';

test('GSM single and multipart boundaries', () => {
  for (const [length, count] of [[1, 1], [160, 1], [161, 2], [306, 2], [307, 3]]) {
    const result = planSms('A'.repeat(length));
    assert.equal(result.encoding, 'GSM-7');
    assert.equal(result.units, length);
    assert.equal(result.segments.length, count);
  }
});

test('every GSM extension consumes two septets', () => {
  const result = planSms('\f^{}\\[~]|€');
  assert.equal(result.encoding, 'GSM-7');
  assert.equal(result.units, 20);
  assert.equal(planSms('^'.repeat(80)).segments.length, 1);
  assert.equal(planSms('^'.repeat(81)).segments.length, 2);
});

test('extension escape cannot straddle parts; aggregate division undercounts', () => {
  const result = planSms('^'.repeat(153));
  assert.equal(result.units, 306);
  assert.deepEqual(result.segments.map(part => part.units), [152, 152, 2]);
  assert.equal(result.segments.map(part => part.text).join(''), '^'.repeat(153));
});

test('Persian, mixed text and UCS-2 boundaries', () => {
  assert.equal(planSms('سلام Hello').encoding, 'UCS-2');
  for (const [length, count] of [[70, 1], [71, 2], [134, 2], [135, 3]]) {
    assert.equal(planSms('ش'.repeat(length)).segments.length, count);
  }
});

test('exact MsgFlow Persian transmission message requires two UCS-2 parts', () => {
  const message = 'سلام! این یک پیام آزمایشی از دستگاه MsgFlow مبتنی بر ESP32 و SIM800C است.';
  const result = planSms(message);
  assert.equal(result.encoding, 'UCS-2');
  assert.equal(result.units, 73);
  assert.deepEqual(result.segments.map(part => part.units), [67, 6]);
  assert.equal(result.segments.map(part => part.text).join(''), message);
});

test('Greek GSM characters and non-GSM accented letters differ', () => {
  assert.equal(planSms('ΔΦΓΛΩΠΨΣΘΞ').encoding, 'GSM-7');
  assert.equal(planSms('á').encoding, 'UCS-2');
  assert.equal(planSms('\u001b').encoding, 'UCS-2');
});

test('rejects unsupported non-BMP and malformed surrogates explicitly', () => {
  for (const body of ['😀', '\ud800', '\udfff', 'a\ud800b']) {
    assert.throws(() => planSms(body), /SMS_UNSUPPORTED_UNICODE/);
  }
});

test('validates empty input, segment bounds and exact policy maximum', () => {
  assert.throws(() => planSms(''), /SMS_BODY_REQUIRED/);
  for (const limit of [0, -1, 256, 1.5, NaN]) {
    assert.throws(() => planSms('hello', limit), /INVALID_SEGMENT_LIMIT/);
  }
  assert.equal(planSms('A'.repeat(1530)).segments.length, 10);
  assert.throws(() => planSms('A'.repeat(1531)), /SMS_TOO_LONG/);
  assert.throws(() => planSms('ش'.repeat(671)), /SMS_TOO_LONG/);
  assert.throws(() => planSms('^'.repeat(153), 2), /SMS_TOO_LONG/);
});

test('packing preserves content and respects capacities across mixed boundaries', () => {
  for (const alphabet of ['A^€B', 'سلام A', 'abc\n']) {
    for (let length = 1; length <= 400; length++) {
      const body = alphabet.repeat(Math.ceil(length / alphabet.length)).slice(0, length);
      const result = planSms(body);
      assert.equal(result.segments.map(part => part.text).join(''), body);
      const capacity = result.encoding === 'GSM-7'
        ? result.segments.length === 1 ? 160 : 153
        : result.segments.length === 1 ? 70 : 67;
      assert.ok(result.segments.every(part => part.units <= capacity && part.units > 0));
      assert.equal(result.segments.reduce((sum, part) => sum + part.units, 0), result.units);
    }
  }
});
