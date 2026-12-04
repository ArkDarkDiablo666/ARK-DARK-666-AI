import assert from 'node:assert/strict';
import * as Y from 'yjs';
import {encode,merge,decode} from './collab67.js';
const seed=new Y.Doc();seed.getText('text').insert(0,'ARK AI');const state=encode(Y.encodeStateAsUpdate(seed));
const a=new Y.Doc(),b=new Y.Doc();Y.applyUpdate(a,decode(state));Y.applyUpdate(b,decode(state));a.getText('text').insert(0,'A: ');b.getText('text').insert(6,' V67');
const au=encode(Y.encodeStateAsUpdate(a,Y.encodeStateVector(seed))),bu=encode(Y.encodeStateAsUpdate(b,Y.encodeStateVector(seed)));
let ab=merge(merge(state,au,null).full,bu,null),ba=merge(merge(state,bu,null).full,au,null);assert.equal(ab.text,ba.text);assert.equal(ab.text,'A: ARK AI V67');assert.equal(merge(ab.full,au,null).text,ab.text);Y.applyUpdate(a,decode(ab.full));a.getText('text').delete(0,3);const del=encode(Y.encodeStateAsUpdate(a,decode(ab.vector)));assert.equal(merge(ab.full,del,null).text,'ARK AI V67');assert.throws(()=>merge(state,'not base64',null));console.log('[PASS] CRDT: concurrent edits, idempotent update, deletion, invalid payload');
