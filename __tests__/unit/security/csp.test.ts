import {
  buildContentSecurityPolicy,
  buildReportOnlyContentSecurityPolicy,
  generateNonce,
  s3FrameHost,
} from '@/lib/security/csp';

const scriptSrc = (csp: string) =>
  csp.split('; ').find((d) => d.startsWith('script-src '))!;

describe('Content-Security-Policy', () => {
  it('NONCE mode: nonce, no unsafe-inline, no unsafe-eval in production', () => {
    const nonce = generateNonce();
    const src = scriptSrc(buildContentSecurityPolicy(nonce, false));
    expect(src).toContain(`'nonce-${nonce}'`);
    expect(src).not.toContain("'unsafe-inline'");
    expect(src).not.toContain("'unsafe-eval'");
  });

  it('STATIC mode (cached public pages): unsafe-inline, no nonce', () => {
    const src = scriptSrc(buildContentSecurityPolicy(undefined, false));
    expect(src).toContain("'unsafe-inline'");
    expect(src).not.toContain('nonce-');
    expect(src).not.toContain("'unsafe-eval'");
  });

  it('allows eval only in development', () => {
    expect(scriptSrc(buildContentSecurityPolicy('n', true))).toContain(
      "'unsafe-eval'"
    );
  });

  it('keeps the framing, base and plugin lockdown in both modes', () => {
    for (const csp of [
      buildContentSecurityPolicy('n', false),
      buildContentSecurityPolicy(undefined, false),
    ]) {
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).toContain("object-src 'none'");
      expect(csp).toContain("base-uri 'self'");
    }
  });

  it('generates a different nonce every time', () => {
    expect(generateNonce()).not.toBe(generateNonce());
  });

  it('report-only policy lists exact hosts (no bare https: / wss:) and reports', () => {
    const csp = buildReportOnlyContentSecurityPolicy('n');
    const directive = (name: string) =>
      csp.split('; ').find((d) => d.startsWith(`${name} `)) ?? '';
    for (const name of ['connect-src', 'img-src', 'frame-src']) {
      expect(directive(name).split(' ')).not.toContain('https:');
    }
    expect(directive('connect-src').split(' ')).not.toContain('wss:');
    expect(csp).toContain('report-uri /api/csp-report');
    // ignored (and warned about) in report-only mode
    expect(csp).not.toContain('upgrade-insecure-requests');
  });

  it('enforced policy reports violations too', () => {
    expect(buildContentSecurityPolicy('n', false)).toContain(
      'report-uri /api/csp-report'
    );
  });

  describe('frame-src and the S3 PDF viewer', () => {
    const frameSrc = (csp: string) =>
      csp.split('; ').find((d) => d.startsWith('frame-src '))!;
    const saved = { ...process.env };
    afterEach(() => {
      process.env = { ...saved };
    });

    it('should allow framing the library bucket (presigned PDF pages) in both policies', () => {
      process.env.AWS_S3_BUCKET_NAME = 'fonosapp';
      process.env.AWS_REGION = 'us-east-1';
      const host = 'https://fonosapp.s3.us-east-1.amazonaws.com';
      expect(frameSrc(buildContentSecurityPolicy(undefined, false))).toContain(
        host
      );
      expect(frameSrc(buildReportOnlyContentSecurityPolicy())).toContain(host);
    });

    it('should allow only that bucket, not every amazonaws.com host', () => {
      const src = frameSrc(buildContentSecurityPolicy(undefined, false));
      expect(src).not.toMatch(/\*\.amazonaws\.com/);
      expect(src).not.toContain('https://s3.amazonaws.com');
    });

    it('should follow the configured bucket and region, with defaults', () => {
      process.env.AWS_S3_BUCKET_NAME = 'my-bucket';
      process.env.AWS_REGION = 'eu-west-1';
      expect(s3FrameHost()).toBe(
        'https://my-bucket.s3.eu-west-1.amazonaws.com'
      );
      delete process.env.AWS_S3_BUCKET_NAME;
      delete process.env.AWS_REGION;
      expect(s3FrameHost()).toBe('https://fonosapp.s3.us-east-1.amazonaws.com');
    });
  });

  it('allows LocalStack S3 only in development', () => {
    expect(buildContentSecurityPolicy('n', true)).toContain(
      'http://localhost:4566'
    );
    expect(buildContentSecurityPolicy('n', false)).not.toContain(
      'localhost:4566'
    );
    expect(buildContentSecurityPolicy(undefined, false)).not.toContain(
      'localhost:4566'
    );
  });
});

// A second worktree runs LocalStack on another port (.dev-instance).
describe('local storage host', () => {
  afterEach(() => {
    delete process.env.AWS_S3_ENDPOINT;
  });

  it('should follow AWS_S3_ENDPOINT in development, and never in production', () => {
    process.env.AWS_S3_ENDPOINT = 'http://localhost:4567';
    const images = (isDev: boolean) =>
      buildContentSecurityPolicy(undefined, isDev)
        .split('; ')
        .find((d) => d.startsWith('img-src'));
    expect(images(true)).toContain('http://localhost:4567');
    expect(images(false)).not.toContain('localhost');
  });
});
