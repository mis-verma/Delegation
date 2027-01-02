import { describe, expect, it } from 'vitest';
import { cardName } from './cardName';

describe('cardName', () => {
  it('leaves out the repeat and the word checklist', () => {
    expect(cardName('Sales Team Daily Checklist (Solan)', 'DAILY')).toBe('Sales Team (Solan)');
    expect(cardName('Accounts Head - Daily', 'DAILY')).toBe('Accounts Head');
    expect(cardName('Account Head Yearly Review', 'YEARLY')).toBe('Account Head Review');
    expect(cardName('weekly stock count', 'WEEKLY')).toBe('Stock count');
    expect(cardName('Cashier Check List', 'MONTHLY')).toBe('Cashier');
    expect(cardName('Accounts Checklist (Monthly)', 'MONTHLY')).toBe('Accounts');
    expect(cardName('Stock checklist - Twice a week', 'TWICE_WEEKLY')).toBe('Stock');
  });
  it('keeps a repeat that is not its own or is part of a longer term', () => {
    expect(cardName('Daily cash tally', 'WEEKLY')).toBe('Daily cash tally');
    expect(cardName('Half Yearly Review', 'YEARLY')).toBe('Half Yearly Review');
    expect(cardName('Bi-weekly meeting', 'WEEKLY')).toBe('Bi-weekly meeting');
    expect(cardName('Daily and weekly cash', 'DAILY')).toBe('Daily and weekly cash');
    expect(cardName('Daily & Weekly Checklist', 'WEEKLY')).toBe('Daily & Weekly');
    expect(cardName('Stock of daily-use items', 'DAILY')).toBe('Stock of daily-use items');
    expect(cardName('Checklist for shutters', 'DAILY')).toBe('Checklist for shutters');
  });
  it('keeps a name whole when nothing else would be left', () => {
    expect(cardName('Daily Checklist', 'DAILY')).toBe('Daily Checklist');
    expect(cardName('Daily Checklist (Solan)', 'DAILY')).toBe('Daily Checklist (Solan)');
  });
  it('works before a repeat is picked, and in Hindi', () => {
    expect(cardName('Store opening checklist', undefined)).toBe('Store opening');
    expect(cardName('दुकान खोलना Daily Checklist', 'DAILY')).toBe('दुकान खोलना');
  });
});
