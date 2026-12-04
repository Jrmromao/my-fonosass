import {
  groupCommits,
  parseCommit,
  parseReleaseNotes,
  latestVersion,
  renderNotes,
  sectionFor,
} from '@/lib/release/notes';

const c = (subject: string, hash = 'abc1234') => ({ hash, subject });

describe('parseCommit', () => {
  it('reads type, scope and the trailing PR number', () => {
    expect(parseCommit(c('feat(landing): Christmas hero decor (#64)'))).toEqual(
      {
        hash: 'abc1234',
        type: 'feat',
        scope: 'landing',
        breaking: false,
        text: 'Christmas hero decor',
        pr: '64',
      }
    );
  });

  it('handles a missing scope, breaking marker and no PR', () => {
    const parsed = parseCommit(c('fix!: drop legacy route'));
    expect(parsed).toMatchObject({
      type: 'fix',
      scope: null,
      breaking: true,
      text: 'drop legacy route',
      pr: null,
    });
  });

  it('keeps non-conventional subjects verbatim as "other"', () => {
    expect(parseCommit(c('Merge branch tweaks'))).toMatchObject({
      type: 'other',
      text: 'Merge branch tweaks',
    });
  });
});

describe('sections', () => {
  it('maps feat/fix/perf/refactor/copy and sends the rest to internal', () => {
    const type = (t: string) => sectionFor(parseCommit(c(`${t}: x`)));
    expect(type('feat')).toBe('features');
    expect(type('fix')).toBe('fixes');
    expect(type('perf')).toBe('improvements');
    expect(type('refactor')).toBe('improvements');
    expect(type('copy')).toBe('improvements');
    expect(type('chore')).toBe('internal');
    expect(type('build')).toBe('internal');
    expect(type('docs')).toBe('internal');
  });

  it('groups commits by section', () => {
    const groups = groupCommits(
      [c('feat: a'), c('fix: b'), c('chore: d')].map(parseCommit)
    );
    expect(groups.features).toHaveLength(1);
    expect(groups.fixes).toHaveLength(1);
    expect(groups.internal).toHaveLength(1);
    expect(groups.improvements).toHaveLength(0);
  });
});

describe('renderNotes', () => {
  const opts = { date: '2026-12-17', since: 'v2026.12.03', until: 'e937754' };

  it('lists only what the commits say, grouped and in a fixed order', () => {
    const md = renderNotes(
      [
        c('chore: tidy', 'h3'),
        c('fix(atividades): stronger blur (#63)', 'h2'),
        c('feat(auditoria): show who did what (#60)', 'h1'),
      ],
      opts
    );
    expect(md).toBe(
      [
        '# Release 2026-12-17',
        '',
        'Commits após `v2026.12.03` até `e937754` (3).',
        'Gerado automaticamente a partir das mensagens de commit.',
        '',
        '## Novidades',
        '',
        '- **auditoria:** show who did what (#60)',
        '',
        '## Correções',
        '',
        '- **atividades:** stronger blur (#63)',
        '',
        '## Interno',
        '',
        '- tidy (h3)',
        '',
      ].join('\n')
    );
  });

  it('says so when there are no commits', () => {
    expect(renderNotes([], opts)).toContain(
      'Nenhuma mudança desde a última release.'
    );
  });

  it('marks breaking changes', () => {
    expect(renderNotes([c('feat!: new api (#9)')], opts)).toContain(
      '- **BREAKING** new api (#9)'
    );
  });
});

describe('parseReleaseNotes', () => {
  it('reads back what renderNotes wrote', () => {
    const md = renderNotes(
      [c('feat(site): new thing (#1)', 'h1'), c('fix: broken (#2)', 'h2')],
      { date: '2026-12-17', since: 'v1', until: 'abc' }
    );
    expect(parseReleaseNotes(md)).toEqual({
      title: 'Release 2026-12-17',
      version: null,
      summary:
        'Commits após `v1` até `abc` (2). Gerado automaticamente a partir das mensagens de commit.',
      sections: [
        { title: 'Novidades', items: ['**site:** new thing (#1)'] },
        { title: 'Correções', items: ['broken (#2)'] },
      ],
    });
  });

  it('handles a file with no sections', () => {
    expect(parseReleaseNotes('# Release 2026-01-01\n')).toEqual({
      title: 'Release 2026-01-01',
      version: null,
      summary: '',
      sections: [],
    });
  });
});

describe('release version', () => {
  const opts = { date: '2026-12-04', since: '637d330', until: 'abc1234' };

  it('puts the version in the title and reads it back', () => {
    const md = renderNotes([c('feat: a (#1)')], { ...opts, version: '0.1' });
    expect(md.split('\n')[0]).toBe('# Release 2026-12-04 (v0.1)');
    expect(parseReleaseNotes(md).version).toBe('0.1');
  });

  it('has no version when none is given', () => {
    const md = renderNotes([c('feat: a (#1)')], opts);
    expect(md.split('\n')[0]).toBe('# Release 2026-12-04');
    expect(parseReleaseNotes(md).version).toBeNull();
  });
});

describe('whole-history release', () => {
  it('says "Todos os commits" when there is no start ref', () => {
    const md = renderNotes([c('feat: a (#1)')], {
      date: '2026-12-04',
      until: 'abc1234',
    });
    expect(md).toContain('Todos os commits até `abc1234` (1).');
    expect(md).not.toContain('Commits após');
  });
});

describe('latestVersion', () => {
  it('returns the newest version and skips releases without one', () => {
    expect(
      latestVersion([{ version: null }, { version: '0.2' }, { version: '0.1' }])
    ).toBe('0.2');
  });

  it('is null when no release has a version', () => {
    expect(latestVersion([{ version: null }])).toBeNull();
    expect(latestVersion([])).toBeNull();
  });
});

describe('hand-written Destaques section', () => {
  it('is read like any other section and keeps its place first', () => {
    const md = [
      '# Release 2026-12-04 (v0.1)',
      '',
      'Resumo gerado.',
      '',
      '## Destaques',
      '',
      '- Agora você pode corrigir o nome no perfil.',
      '',
      '## Novidades',
      '',
      '- **site:** x (#1)',
      '',
    ].join('\n');
    const parsed = parseReleaseNotes(md);
    expect(parsed.sections.map((s) => s.title)).toEqual([
      'Destaques',
      'Novidades',
    ]);
    expect(parsed.sections[0].items).toEqual([
      'Agora você pode corrigir o nome no perfil.',
    ]);
  });
});
