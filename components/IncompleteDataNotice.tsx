// components/IncompleteDataNotice.tsx
'use client';

import { AlertTriangle } from 'lucide-react';

/** Says on the page that a result is incomplete, for example because one policy could not be read. The rest of the result stays visible. */
export function IncompleteDataNotice({ warnings }: Readonly<{ warnings: string[] }>) {
    if (warnings.length === 0) return null;

    return (
        <output className="mb-4 block rounded-lg border border-amber-300 bg-amber-50 p-4 dark:border-amber-700 dark:bg-amber-950">
            <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
                <div className="space-y-1">
                    <h3 className="font-medium text-amber-900 dark:text-amber-100">This result may be incomplete</h3>
                    {warnings.map((warning, index) => (
                        // Two policies can have the same name, so the text alone is not a unique key.
                        <p key={`${index}-${warning}`} className="text-sm text-amber-800 dark:text-amber-200">{warning}</p>
                    ))}
                </div>
            </div>
        </output>
    );
}
