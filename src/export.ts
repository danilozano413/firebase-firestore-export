import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { type CollectionReference, type Firestore, getFirestore } from 'firebase-admin/firestore';
import { type AppOptions, resolveApp } from './app.js';
import { encodeData } from './codec.js';

export const EXPORT_FORMAT = 'firebase-firestore-export';
export const EXPORT_VERSION = 1;

export interface ExportedDocument {
    /** Encoded fields. Missing when the document does not exist but has subcollections. */
    data?: Record<string, unknown>;
    /** Subcollections by collection id. */
    collections?: Record<string, ExportedCollection>;
}

/** Documents by document id. */
export type ExportedCollection = Record<string, ExportedDocument>;

export interface FirestoreExport {
    meta: {
        format: typeof EXPORT_FORMAT;
        version: number;
        projectId: string | null;
        databaseId: string;
        exportedAt: string;
        documents: number;
    };
    /** Exported collections by collection path (`users`, `users/abc/orders`...). */
    collections: Record<string, ExportedCollection>;
}

export interface ExportOptions extends AppOptions {
    /** Firestore database id. Defaults to `(default)`. */
    databaseId?: string;
    /** Collection paths to export. Defaults to every root collection. */
    collections?: string[];
    /** Export subcollections recursively. Defaults to `true`. */
    subcollections?: boolean;
    /** Called after each document is read. */
    onDocument?: (path: string) => void;
}

const CHUNK_SIZE = 100;

/** Firestore instance for the given options. */
export function resolveFirestore(options: AppOptions & { databaseId?: string } = {}): Firestore {
    const app = resolveApp(options);
    return options.databaseId ? getFirestore(app, options.databaseId) : getFirestore(app);
}

/** Exports a single collection, including documents that only exist as parents of subcollections. */
export async function exportCollection(
    collection: CollectionReference,
    options: Pick<ExportOptions, 'subcollections' | 'onDocument'> = {}
): Promise<ExportedCollection> {
    const result: ExportedCollection = {};
    const references = await collection.listDocuments();

    for (let index = 0; index < references.length; index += CHUNK_SIZE) {
        const snapshots = await collection.firestore.getAll(...references.slice(index, index + CHUNK_SIZE));
        await Promise.all(
            snapshots.map(async (snapshot) => {
                const document: ExportedDocument = {};
                const data = snapshot.data();
                if (data) {
                    document.data = encodeData(data);
                }
                if (options.subcollections !== false) {
                    for (const subcollection of await snapshot.ref.listCollections()) {
                        document.collections ??= {};
                        document.collections[subcollection.id] = await exportCollection(subcollection, options);
                    }
                }
                if (document.data || document.collections) {
                    result[snapshot.id] = document;
                    options.onDocument?.(snapshot.ref.path);
                }
            })
        );
    }
    return result;
}

/** Exports the database (or the selected collections) into a JSON-serializable object. */
export async function exportFirestore(options: ExportOptions = {}): Promise<FirestoreExport> {
    const firestore = resolveFirestore(options);
    const roots = options.collections?.length
        ? options.collections.map((path) => firestore.collection(path))
        : await firestore.listCollections();

    let documents = 0;
    const collections: Record<string, ExportedCollection> = {};
    for (const root of roots) {
        collections[root.path] = await exportCollection(root, {
            subcollections: options.subcollections,
            onDocument: (path) => {
                documents++;
                options.onDocument?.(path);
            }
        });
    }

    return {
        meta: {
            format: EXPORT_FORMAT,
            version: EXPORT_VERSION,
            projectId: resolveApp(options).options.projectId ?? process.env.GCLOUD_PROJECT ?? null,
            databaseId: options.databaseId ?? '(default)',
            exportedAt: new Date().toISOString(),
            documents
        },
        collections
    };
}

/** Exports the database and writes it to `file`. Returns the exported object. */
export async function exportFirestoreToFile(
    file: string,
    options: ExportOptions & { compact?: boolean } = {}
): Promise<FirestoreExport> {
    const data = await exportFirestore(options);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(data, null, options.compact ? undefined : 2) + '\n');
    return data;
}
