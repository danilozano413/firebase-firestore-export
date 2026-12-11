#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { exportFirestore, exportFirestoreToFile } from './export.js';

const HELP = `Usage: firebase-firestore-export [options]

Exports Cloud Firestore to a JSON file that firebase-firestore-import can restore.

Options:
  -p, --project <id>         Firebase project id (default: from credentials/environment)
  -c, --credentials <file>   Service account JSON (default: Application Default Credentials)
  -d, --database <id>        Firestore database id (default: "(default)")
  -o, --output <file>        File to write (default: stdout)
      --collections <list>   Comma separated collection paths (default: all root collections)
      --no-subcollections    Do not export subcollections
      --compact              Do not indent the JSON
  -v, --version              Print the version
  -h, --help                 Print this help
`;

async function main(): Promise<void> {
    const { values } = parseArgs({
        options: {
            project: { type: 'string', short: 'p' },
            credentials: { type: 'string', short: 'c' },
            database: { type: 'string', short: 'd' },
            output: { type: 'string', short: 'o' },
            collections: { type: 'string' },
            'no-subcollections': { type: 'boolean' },
            compact: { type: 'boolean' },
            version: { type: 'boolean', short: 'v' },
            help: { type: 'boolean', short: 'h' }
        }
    });

    if (values.help) {
        process.stdout.write(HELP);
        return;
    }
    if (values.version) {
        const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
        process.stdout.write(`${pkg.version}\n`);
        return;
    }

    const options = {
        projectId: values.project,
        credentials: values.credentials,
        databaseId: values.database,
        collections: values.collections
            ?.split(',')
            .map((path) => path.trim())
            .filter(Boolean),
        subcollections: !values['no-subcollections'],
        compact: values.compact
    };

    if (values.output) {
        const data = await exportFirestoreToFile(values.output, options);
        process.stderr.write(`Exported ${data.meta.documents} documents to ${values.output}\n`);
    } else {
        const data = await exportFirestore(options);
        process.stdout.write(JSON.stringify(data, null, values.compact ? undefined : 2) + '\n');
    }
}

main().catch((error: unknown) => {
    process.stderr.write(`firebase-firestore-export: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
});
