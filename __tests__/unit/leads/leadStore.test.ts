import {
  appendLead,
  leadsDailyKey,
  leadsToCsv,
  type StoredLead,
} from '@/lib/leads/leadStore';

const lead = (overrides: Partial<StoredLead> = {}): StoredLead => ({
  email: 'ana@example.com',
  source: 'roleta',
  phoneme: 's',
  date: '2026-12-23T10:00:00.000Z',
  ...overrides,
});

describe('leadStore', () => {
  it('builds the daily key under leads/daily', () => {
    expect(leadsDailyKey('2026-12-23')).toBe(
      'leads/daily/leads-2026-12-23.json'
    );
  });

  it('appends a new lead to the day list', () => {
    const { entries, added } = appendLead([], lead());
    expect(added).toBe(true);
    expect(entries).toHaveLength(1);
    expect(entries[0].email).toBe('ana@example.com');
  });

  it('ignores duplicate e-mails on the same day', () => {
    const first = appendLead([], lead());
    const second = appendLead(
      first.entries,
      lead({ source: 'landing', phoneme: undefined as never })
    );
    expect(second.added).toBe(false);
    expect(second.entries).toBe(first.entries);
  });

  it('exports CSV with header and escaped values', () => {
    const csv = leadsToCsv([
      lead(),
      lead({ email: 'bia@example.com', phoneme: null, source: 'landing' }),
    ]);
    const lines = csv.trim().split('\n');
    expect(lines[0]).toBe('email,source,phoneme,date');
    expect(lines[1]).toBe(
      '"ana@example.com","roleta","s","2026-12-23T10:00:00.000Z"'
    );
    expect(lines[2]).toBe(
      '"bia@example.com","landing","","2026-12-23T10:00:00.000Z"'
    );
  });

  it('exports only the header when there are no leads', () => {
    expect(leadsToCsv([])).toBe('email,source,phoneme,date\n');
  });
});
