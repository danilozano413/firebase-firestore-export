# firebase-firestore-export

Export Cloud Firestore collections, including subcollections, to a single JSON file that keeps Firestore types (timestamps, geopoints, references, bytes, vectors). Use it from the command line or as a library.

The file can be restored with [firebase-firestore-import](https://github.com/danilozano413/firebase-firestore-import).

## Install

Requires Node.js 22.23+ and `firebase-admin` 12+ (peer dependency).

```bash
npm install github:danilozano413/firebase-firestore-export firebase-admin
```

## CLI

```bash
npx firebase-firestore-export --project my-project --output firestore.json
```

```
Usage: firebase-firestore-export [options]

  -p, --project <id>         Firebase project id (default: from credentials/environment)
  -c, --credentials <file>   Service account JSON (default: Application Default Credentials)
  -d, --database <id>        Firestore database id (default: "(default)")
  -o, --output <file>        File to write (default: stdout)
      --collections <list>   Comma separated collection paths (default: all root collections)
      --no-subcollections    Do not export subcollections
      --compact              Do not indent the JSON
```

## Library

```ts
import { exportFirestore, exportFirestoreToFile } from 'firebase-firestore-export';

// to a file
await exportFirestoreToFile('firestore.json', { projectId: 'my-project' });

// in memory, only some collections, reusing your own firebase-admin app
const data = await exportFirestore({ app, collections: ['users', 'users/ana/orders'], subcollections: false });
```

| Option           | Default              | Description                                                                |
| ---------------- | -------------------- | -------------------------------------------------------------------------- |
| `app`            |                      | An initialized firebase-admin app. Overrides `projectId` and `credentials` |
| `projectId`      | from credentials     | Firebase project id                                                        |
| `credentials`    | ADC                  | Path to a service account JSON file                                        |
| `databaseId`     | `(default)`          | Firestore database id                                                      |
| `collections`    | all root collections | Collection paths to export                                                 |
| `subcollections` | `true`               | Export subcollections recursively                                          |
| `onDocument`     |                      | Callback with the path of each exported document                           |

`encodeValue` / `decodeValue` / `encodeData` / `decodeData` are also exported if you need the codec on its own.

## File format

```json
{
    "meta": {
        "format": "firebase-firestore-export",
        "version": 1,
        "projectId": "my-project",
        "databaseId": "(default)",
        "exportedAt": "2024-05-17T09:30:05.123Z",
        "documents": 3
    },
    "collections": {
        "users": {
            "ana": {
                "data": {
                    "name": "Ana",
                    "born": {
                        "__type__": "timestamp",
                        "seconds": 100,
                        "nanoseconds": 0,
                        "iso": "1970-01-01T00:01:40.000Z"
                    },
                    "friend": { "__type__": "reference", "path": "users/bob" }
                },
                "collections": {
                    "orders": { "o1": { "data": { "total": 10 } } }
                }
            }
        }
    }
}
```

- `collections` is keyed by collection path, each collection by document id.
- A document without `data` does not exist in Firestore but has subcollections.
- Values JSON cannot represent are wrapped in an object with a `__type__` key: `timestamp`, `geopoint`, `reference`, `bytes` (base64), `vector` and `double` (`NaN`, `Infinity`, `-Infinity`).

## Limitations

- The whole export is built in memory and every document is read (and billed as a read). For very large databases prefer the [managed export](https://firebase.google.com/docs/firestore/manage-data/export-import).
- A map field that has its own `__type__` key would be misread on import.

## Related packages

These packages are designed to work together:

| Package                                                                                 | What it does                                                                       |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| [firebase-auth-export](https://github.com/danilozano413/firebase-auth-export)           | Export Authentication users to JSON                                                |
| [firebase-auth-import](https://github.com/danilozano413/firebase-auth-import)           | Import that JSON back into Authentication (uses `firebase-auth-export`)            |
| [firebase-auth-backup](https://github.com/danilozano413/firebase-auth-backup)           | Timestamped Authentication backups with retention and restore (uses the two above) |
| [firebase-firestore-export](https://github.com/danilozano413/firebase-firestore-export) | Export Cloud Firestore to type-preserving JSON                                     |
| [firebase-firestore-import](https://github.com/danilozano413/firebase-firestore-import) | Import that JSON back into Cloud Firestore (uses `firebase-firestore-export`)      |
| [firebase-project-backup](https://github.com/danilozano413/firebase-project-backup)     | Full project backup and restore (uses the export and import packages)              |

## Authentication

All the tools use [firebase-admin](https://firebase.google.com/docs/admin/setup). Credentials are resolved in this order:

1. `--credentials <service-account.json>` (or the `credentials` option).
2. [Application Default Credentials](https://cloud.google.com/docs/authentication/application-default-credentials): `GOOGLE_APPLICATION_CREDENTIALS`, `gcloud auth application-default login`, or the runtime service account on Google Cloud.

When the emulator variables (`FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST`, `FIREBASE_STORAGE_EMULATOR_HOST`) are set, the tools talk to the [Firebase Emulator Suite](https://firebase.google.com/docs/emulator-suite) and need no credentials, only `--project`.

## Development

```bash
npm install
npm test              # unit tests
npm run test:emulator # integration tests against the Firebase emulators (needs Java)
```

## License

[Apache-2.0](LICENSE)
