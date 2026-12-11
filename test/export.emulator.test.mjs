import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { promisify } from 'node:util';
import { GeoPoint, Timestamp } from 'firebase-admin/firestore';
import { exportFirestore, resolveFirestore } from '../dist/index.js';

const run = promisify(execFile);
const projectId = 'demo-test';
const firestore = resolveFirestore({ projectId });

before(async () => {
    assert.ok(process.env.FIRESTORE_EMULATOR_HOST, 'run with "npm run test:emulator"');
    await firestore.recursiveDelete(firestore.collection('users'));
    await firestore.recursiveDelete(firestore.collection('settings'));
    await firestore
        .doc('users/ana')
        .set({ name: 'Ana', born: new Timestamp(100, 0), friend: firestore.doc('users/bob') });
    await firestore.doc('users/bob').set({ name: 'Bob', home: new GeoPoint(1, 2) });
    await firestore.doc('users/ana/orders/o1').set({ total: 10 });
    await firestore.doc('users/ghost/orders/o2').set({ total: 20 });
    await firestore.doc('settings/app').set({ theme: 'dark' });
});

after(() => firestore.terminate());

test('exports every root collection with subcollections', async () => {
    const data = await exportFirestore({ projectId });
    assert.deepEqual(Object.keys(data.collections).sort(), ['settings', 'users']);
    assert.equal(data.meta.documents, 6);
    assert.equal(data.collections.users.ana.data.name, 'Ana');
    assert.equal(data.collections.users.ana.data.born.__type__, 'timestamp');
    assert.equal(data.collections.users.ana.data.friend.path, 'users/bob');
    assert.equal(data.collections.users.ana.collections.orders.o1.data.total, 10);
    assert.equal(data.collections.users.ghost.data, undefined, 'missing parent documents have no data');
    assert.equal(data.collections.users.ghost.collections.orders.o2.data.total, 20);
});

test('honours the collections and subcollections options', async () => {
    const data = await exportFirestore({ projectId, collections: ['users'], subcollections: false });
    assert.deepEqual(Object.keys(data.collections), ['users']);
    assert.deepEqual(Object.keys(data.collections.users).sort(), ['ana', 'bob']);
    assert.equal(data.collections.users.ana.collections, undefined);

    const nested = await exportFirestore({ projectId, collections: ['users/ana/orders'] });
    assert.deepEqual(nested.collections, { 'users/ana/orders': { o1: { data: { total: 10 } } } });
});

test('cli writes the export file', async () => {
    const file = join(tmpdir(), `firestore-export-${process.pid}.json`);
    const { stderr } = await run(process.execPath, [
        'dist/cli.js',
        '-p',
        projectId,
        '-o',
        file,
        '--collections',
        'settings'
    ]);
    assert.match(stderr, /Exported 1 documents/);
    const data = JSON.parse(await readFile(file, 'utf8'));
    assert.equal(data.meta.format, 'firebase-firestore-export');
    assert.deepEqual(data.collections, { settings: { app: { data: { theme: 'dark' } } } });
    await rm(file);
});
