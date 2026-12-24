import { describe, expect, it } from 'vitest';
import { fileLabels, isAcceptedFile } from './importFile';
import { blankLabel, matchState, requiredState } from './importFieldState';

describe('matchState', () => {
  it('is fine when the file left the cell empty', () => {
    expect(matchState('', undefined, 'none')).toBe('ok');
    expect(matchState('', '', 'none')).toBe('ok');
  });

  it('must be fixed when the name in the file matched nothing', () => {
    expect(matchState('', 'Acounts', 'none')).toBe('fix');
  });

  it('asks for a look when the match is a guess, and not when it is exact', () => {
    expect(matchState('d1', 'Acounts', 'fuzzy')).toBe('check');
    expect(matchState('d1', 'Accounts', 'exact')).toBe('ok');
  });
});

describe('requiredState', () => {
  it('treats spaces as empty', () => {
    expect(requiredState('   ')).toBe('fix');
    expect(requiredState('Title')).toBe('ok');
  });
});

describe('import files', () => {
  it('checks the last extension, in any letter case', () => {
    expect(isAcceptedFile('People.March.XLSX', ['.csv', '.xlsx'])).toBe(true);
    expect(isAcceptedFile('people.xlsx.pdf', ['.csv', '.xlsx'])).toBe(false);
    expect(isAcceptedFile('people', ['.csv', '.xlsx'])).toBe(false);
  });

  it('names each kind once', () => {
    expect(fileLabels(['.csv', '.xlsx', '.xls', '.pdf'])).toEqual(['CSV', 'Excel', 'PDF']);
  });
});

describe('blankLabel', () => {
  it('names what the file said when nothing matched it', () => {
    expect(blankLabel('Accounts', 'No department')).toBe('Not found: Accounts');
    expect(blankLabel('Ravi Verma', 'Unassigned', 'shared')).toBe('Which Ravi Verma?');
    expect(blankLabel(undefined, 'No department')).toBe('No department');
    expect(blankLabel('', 'No department')).toBe('No department');
  });
});
