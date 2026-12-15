// lib/registrationNextStep.ts
//
// Issue 605: "Start here" and the docs link straight to registration, which skipped the check of /auth/verify. An organization that
// already exists then ran the whole onboarding again. Only a 404, or an answer without a customer, shows the form; a customer that
// exists goes to /auth/verify, which sends it on (Home or Connect your tenant). An answer that could not be read keeps the form, as
// before. Pure, so `node --test` covers it.

export function registrationNextStep(status: number, data: { id?: string | null } | null | undefined): 'register' | 'verify' {
    if (status === 404) return 'register';
    if (status >= 200 && status < 300 && data?.id) return 'verify';
    return 'register';
}
