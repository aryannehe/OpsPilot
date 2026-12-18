const { canTransition, allowedNextStatuses } = require('../src/services/stateMachine');
const { computeSlaDueAt, HOUR_MS } = require('../src/services/sla');

describe('state machine', () => {
  test.each([
    ['open', 'investigating'],
    ['investigating', 'identified'],
    ['identified', 'resolved'],
    ['resolved', 'closed'],
    ['resolved', 'investigating'],
  ])('allows %s -> %s', (from, to) => expect(canTransition(from, to)).toBe(true));

  test.each([
    ['open', 'resolved'],
    ['open', 'closed'],
    ['investigating', 'resolved'],
    ['closed', 'investigating'],
    ['closed', 'open'],
    ['identified', 'open'],
  ])('rejects %s -> %s', (from, to) => expect(canTransition(from, to)).toBe(false));

  test('closed is terminal and unknown states have no transitions', () => {
    expect(allowedNextStatuses('closed')).toEqual([]);
    expect(allowedNextStatuses('banana')).toEqual([]);
  });
});

describe('SLA', () => {
  const t0 = new Date('2026-01-01T00:00:00Z');
  test.each([
    ['critical', 1],
    ['high', 4],
    ['medium', 24],
    ['low', 72],
  ])('%s incidents are due in %ih', (sev, h) => {
    expect(computeSlaDueAt(sev, t0).getTime() - t0.getTime()).toBe(h * HOUR_MS);
  });

  test('unknown severity throws', () => expect(() => computeSlaDueAt('urgent')).toThrow());
});
