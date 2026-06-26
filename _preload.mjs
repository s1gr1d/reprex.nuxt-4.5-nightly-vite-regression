import EventEmitter from 'node:events';

const TAG = '[REPRO]';
const UPGRADE = 'upgrade';

const LISTENER_METHODS = [
  'on',
  'addListener',
  'once',
  'prependListener',
  'prependOnceListener',
];

console.log(`${TAG} preload script loaded`);

function describeEmitter(emitter) {
  return emitter?.constructor?.name ?? Object.prototype.toString.call(emitter);
}

function describeListener(listener) {
  if (typeof listener !== 'function') return String(listener);
  return listener.name || '(anonymous)';
}

function patchListenerMethod(methodName, original) {
  EventEmitter.prototype[methodName] = function (event, listener, ...rest) {
    if (event === UPGRADE && typeof listener === 'function') {
      const existing = this.listenerCount(UPGRADE);
      console.log(
        `${TAG} ${methodName}("${UPGRADE}", ${describeListener(listener)}) on ${describeEmitter(this)} — existing: ${existing}`,
      );

      if (existing >= 1) {
        console.warn(
          `${TAG} DUPLICATE upgrade listener — total will be ${existing + 1}`,
        );
        console.warn(new Error('registration stack').stack.split('\n').slice(2, 8).join('\n'));
      }
    }

    return original.call(this, event, listener, ...rest);
  };
}

for (const method of LISTENER_METHODS) {
  const original = EventEmitter.prototype[method];
  if (typeof original === 'function') {
    patchListenerMethod(method, original);
  }
}
