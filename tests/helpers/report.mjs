import { fail } from 'node:assert/strict';

/** Fails with the whole list, so one run shows everything there is to fix. */
export const none = (problems, hint = '') => { if (problems.length) fail([hint, ...problems].filter(Boolean).join('\n')); };

/** Something worth fixing that shouldn't stop a deploy. Shows up in the test output and in the deploy's summary. */
export const warn = (t, message) => t.diagnostic(`⚠ ${message}`);
