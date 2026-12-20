import { csvCell, csvRow, minorToDecimalString } from './csv';

describe('minorToDecimalString', () => {
  it.each([
    [100_050, 2, '1000.50'],
    [5, 2, '0.05'],
    [0, 2, '0.00'],
    [-1234, 2, '-12.34'],
    [700, 0, '700'],
  ])('%i (exp %i) → %s', (minor, exp, expected) => {
    expect(minorToDecimalString(minor, exp)).toBe(expected);
  });
});

describe('csvCell', () => {
  it('leaves plain text alone', () => expect(csvCell('Market')).toBe('Market'));
  it('quotes separators and quotes', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line\nbreak')).toBe('"line\nbreak"');
  });
  it('neutralises formulas', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+1')).toBe(`"'+1"`);
    expect(csvCell('@cmd')).toBe(`"'@cmd"`);
  });
  it('neutralises formulas hidden behind whitespace or full-width signs', () => {
    expect(csvCell(' =1+1')).toBe(`"' =1+1"`);
    expect(csvCell('\u00a0-2')).toBe(`"'\u00a0-2"`);
    expect(csvCell('\uFF1DSUM(A1)')).toBe(`"'\uFF1DSUM(A1)"`);
    expect(csvCell('Market alışverişi')).toBe('Market alışverişi');
  });
  it('joins a row', () =>
    expect(csvRow(['2026-12-01', 'Yeme & İçme', '750.00'])).toBe('2026-12-01,Yeme & İçme,750.00'));
});
