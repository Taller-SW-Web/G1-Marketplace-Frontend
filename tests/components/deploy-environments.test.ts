import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ciWorkflow = readFileSync(
  resolve(process.cwd(), '.github/workflows/ci-quality-tests.yml'),
  'utf8'
);

const cdWorkflow = readFileSync(
  resolve(process.cwd(), '.github/workflows/cd.yml'),
  'utf8'
);

describe('CI/CD consolidated deploy path & required check', () => {
  it('reports the required consolidated build/security check in ci-quality-tests.yml', () => {
    expect(ciWorkflow).toContain('name: CI candidato · Build y Seguridad (Semgrep, Gitleaks, SCA, OSV)');
  });

  it('enforces a single Vercel API production deploy path in cd.yml without unverified hooks or duplicate deploy jobs', () => {
    expect(cdWorkflow).toContain('deploy-production:');
    expect(cdWorkflow).toContain('VERCEL_TOKEN');
    expect(cdWorkflow).toContain('VERCEL_PROJECT_ID');
    expect(cdWorkflow).not.toContain('VERCEL_DEPLOY_HOOK_URL');
    expect(cdWorkflow).not.toContain('  deploy:');
    expect(cdWorkflow).not.toContain('  deploy-staging:');
  });
});
