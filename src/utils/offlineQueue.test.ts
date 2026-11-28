import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enqueueOfflineMutation,
  flushOfflineQueue,
  getOfflineQueue,
} from './offlineQueue';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
  };
}

test('offlineQueue enqueues and flushes mutations reliably', async () => {
  const mem = createMemoryStorage();
  enqueueOfflineMutation(
    { type: 'SAVE_JOURNAL', payload: { topic: 'Ekosistem' }, label: 'Jurnal Ekosistem' },
    mem
  );
  enqueueOfflineMutation(
    { type: 'SAVE_ANECDOTAL', payload: { studentId: 5 }, label: 'Catatan Anekdot' },
    mem
  );

  assert.equal(getOfflineQueue(mem).length, 2);

  const executed: string[] = [];
  const result = await flushOfflineQueue(async (m) => {
    if (m.type === 'SAVE_ANECDOTAL') {
      throw new Error('Temporary failure');
    }
    executed.push(m.type);
  }, mem);

  assert.equal(result.syncedCount, 1);
  assert.equal(result.remainingCount, 1);
  assert.deepEqual(executed, ['SAVE_JOURNAL']);
  assert.equal(getOfflineQueue(mem).length, 1);

  const secondPass = await flushOfflineQueue(async (m) => {
    executed.push(m.type);
  }, mem);
  assert.equal(secondPass.syncedCount, 1);
  assert.equal(secondPass.remainingCount, 0);
  assert.equal(getOfflineQueue(mem).length, 0);
});
