import { utf8ByteLength } from './utf8';

describe('utf8ByteLength', () => {
  it.each([
    ['', 0],
    ['abc', 3],
    ['ğüşıöç', 12],
    ['₺', 3],
    ['🍔', 4],
    ['Dışarıda yemek 🍔🍕 hafta!', 33],
    ['\ud83c', 3],
    ['a\udf54b', 5],
  ])('%j is %i bytes, as TextEncoder encodes it', (text, bytes) => {
    expect(utf8ByteLength(text)).toBe(bytes);
    expect(utf8ByteLength(text)).toBe(new TextEncoder().encode(text).length);
  });

  it('is larger than string.length for non-ASCII text (the size check must not use length)', () => {
    const text = 'ş'.repeat(10);
    expect(text.length).toBe(10);
    expect(utf8ByteLength(text)).toBe(20);
  });
});
