import { readFileSync } from 'node:fs';
import { type App, cert, getApps, initializeApp } from 'firebase-admin/app';

export interface AppOptions {
    /** Already initialized firebase-admin app. When set, `projectId` and `credentials` are ignored. */
    app?: App;
    /** Firebase project id. Defaults to the one in the credentials / environment. */
    projectId?: string;
    /** Path to a service account JSON file. Defaults to Application Default Credentials. */
    credentials?: string;
}

/**
 * Returns the firebase-admin app described by the options, creating it the first time.
 * Works against the emulators when the `*_EMULATOR_HOST` variables are set.
 */
export function resolveApp(options: AppOptions = {}): App {
    if (options.app) {
        return options.app;
    }
    const projectId = options.projectId ?? process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT;
    const name = `firebase-tools:${projectId ?? 'default'}:${options.credentials ?? 'adc'}`;
    const existing = getApps().find((app) => app.name === name);
    if (existing) {
        return existing;
    }
    return initializeApp(
        {
            ...(options.credentials ? { credential: cert(JSON.parse(readFileSync(options.credentials, 'utf8'))) } : {}),
            ...(projectId ? { projectId } : {})
        },
        name
    );
}
