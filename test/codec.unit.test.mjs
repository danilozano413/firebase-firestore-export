import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initializeApp } from 'firebase-admin/app';
import { FieldValue, GeoPoint, Timestamp, getFirestore } from 'firebase-admin/firestore';
import { decodeData, encodeData } from '../dist/index.js';

const firestore = getFirestore(initializeApp({ projectId: 'demo-test' }, 'codec'));

test('plain values are left untouched', () => {
    const data = {
        text: 'a',
        number: 1.5,
        flag: true,
        nothing: null,
        list: [1, 'b', { c: 2 }],
        map: { deep: { x: 1 } }
    };
    assert.deepEqual(encodeData(data), data);
    assert.deepEqual(decodeData(encodeData(data), firestore), data);
});

test('firestore types survive a JSON round trip', () => {
    const data = {
        date: new Timestamp(1700000000, 123000000),
        place: new GeoPoint(39.47, -0.37),
        ref: firestore.doc('users/abc'),
        bytes: Buffer.from('hello'),
        vector: FieldValue.vector([1, 2, 3]),
        nan: NaN,
        nested: { list: [new Timestamp(1, 0), { place: new GeoPoint(1, 2) }] }
    };
    const json = JSON.parse(JSON.stringify(encodeData(data)));
    assert.equal(json.date.iso, '2023-11-14T22:13:20.123Z');
    assert.deepEqual(json.ref, { __type__: 'reference', path: 'users/abc' });

    const decoded = decodeData(json, firestore);
    assert.ok(decoded.date.isEqual(data.date));
    assert.ok(decoded.place.isEqual(data.place));
    assert.equal(decoded.ref.path, 'users/abc');
    assert.equal(decoded.bytes.toString(), 'hello');
    assert.deepEqual(decoded.vector.toArray(), [1, 2, 3]);
    assert.ok(Number.isNaN(decoded.nan));
    assert.ok(decoded.nested.list[0].isEqual(new Timestamp(1, 0)));
    assert.ok(decoded.nested.list[1].place.isEqual(new GeoPoint(1, 2)));
});
