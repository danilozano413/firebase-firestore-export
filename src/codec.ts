import { DocumentReference, FieldValue, type Firestore, GeoPoint, Timestamp } from 'firebase-admin/firestore';

/** Key that marks an encoded Firestore-specific value inside the JSON. */
export const TYPE_KEY = '__type__';

export type EncodedValue =
    | { [TYPE_KEY]: 'timestamp'; seconds: number; nanoseconds: number; iso: string }
    | { [TYPE_KEY]: 'geopoint'; latitude: number; longitude: number }
    | { [TYPE_KEY]: 'reference'; path: string }
    | { [TYPE_KEY]: 'bytes'; base64: string }
    | { [TYPE_KEY]: 'vector'; values: number[] }
    | { [TYPE_KEY]: 'double'; value: 'NaN' | 'Infinity' | '-Infinity' };

const isVector = (value: object): value is { toArray(): number[] } =>
    value.constructor?.name === 'VectorValue' && typeof (value as { toArray?: unknown }).toArray === 'function';

/** Converts a Firestore value into plain JSON, keeping the types JSON cannot represent. */
export function encodeValue(value: unknown): unknown {
    if (value === null || value === undefined) {
        return null;
    }
    if (typeof value === 'number' && !Number.isFinite(value)) {
        return { [TYPE_KEY]: 'double', value: String(value) };
    }
    if (typeof value !== 'object') {
        return value;
    }
    if (value instanceof Timestamp) {
        return {
            [TYPE_KEY]: 'timestamp',
            seconds: value.seconds,
            nanoseconds: value.nanoseconds,
            iso: value.toDate().toISOString()
        };
    }
    if (value instanceof GeoPoint) {
        return { [TYPE_KEY]: 'geopoint', latitude: value.latitude, longitude: value.longitude };
    }
    if (value instanceof DocumentReference) {
        return { [TYPE_KEY]: 'reference', path: value.path };
    }
    if (value instanceof Uint8Array) {
        return { [TYPE_KEY]: 'bytes', base64: Buffer.from(value).toString('base64') };
    }
    if (isVector(value)) {
        return { [TYPE_KEY]: 'vector', values: value.toArray() };
    }
    if (Array.isArray(value)) {
        return value.map(encodeValue);
    }
    return encodeData(value as Record<string, unknown>);
}

/** Encodes the fields of a document. */
export function encodeData(data: Record<string, unknown>): Record<string, unknown> {
    return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, encodeValue(value)]));
}

/** Reverts {@link encodeValue}. The Firestore instance is needed to rebuild document references. */
export function decodeValue(value: unknown, firestore: Firestore): unknown {
    if (value === null || typeof value !== 'object') {
        return value;
    }
    if (Array.isArray(value)) {
        return value.map((item) => decodeValue(item, firestore));
    }
    const encoded = value as Partial<EncodedValue> & Record<string, unknown>;
    switch (encoded[TYPE_KEY]) {
        case 'timestamp':
            return new Timestamp(encoded.seconds as number, encoded.nanoseconds as number);
        case 'geopoint':
            return new GeoPoint(encoded.latitude as number, encoded.longitude as number);
        case 'reference':
            return firestore.doc(encoded.path as string);
        case 'bytes':
            return Buffer.from(encoded.base64 as string, 'base64');
        case 'vector':
            return FieldValue.vector(encoded.values as number[]);
        case 'double':
            return Number(encoded.value);
        default:
            return decodeData(encoded, firestore);
    }
}

/** Decodes the fields of a document. */
export function decodeData(data: Record<string, unknown>, firestore: Firestore): Record<string, unknown> {
    return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, decodeValue(value, firestore)]));
}
