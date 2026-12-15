// Run with `node --test lib/registrationNextStep.test.ts`.
//
// Issue 605: "Start here" and the docs link straight to registration, so an organization that already exists ran the onboarding again
// and its consent failed. The registration page now asks the API first. All data is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registrationNextStep } from './registrationNextStep.ts';

test('an organization that already exists is sent to the check of /auth/verify, never to the form', () => {
    assert.equal(registrationNextStep(200, { id: '00000000-0000-0000-0000-000000000005' }), 'verify');
});

test('an organization that does not exist yet gets the form', () => {
    assert.equal(registrationNextStep(404, null), 'register');
    assert.equal(registrationNextStep(200, { id: null }), 'register');
    assert.equal(registrationNextStep(200, null), 'register');
});

test('an answer that could not be read keeps the form, as before', () => {
    assert.equal(registrationNextStep(500, null), 'register');
    assert.equal(registrationNextStep(403, { id: '00000000-0000-0000-0000-000000000005' }), 'register');
});
