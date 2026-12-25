import { EventEmitter } from 'events';

const emitter = new EventEmitter();
emitter.setMaxListeners(500);

const MESSAGE_EVENT = 'new_message';
const MANUAL_EVENT = 'manual_message';
const ACTIVITY_EVENT = 'clinic_activity';

export function notifyNewMessage(waId) {
  emitter.emit(MESSAGE_EVENT, waId);
}

export function onNewMessage(callback) {
  emitter.on(MESSAGE_EVENT, callback);
  return () => emitter.off(MESSAGE_EVENT, callback);
}

export function notifyManualMessage(data) {
  emitter.emit(MANUAL_EVENT, data);
}

export function onManualMessage(callback) {
  emitter.on(MANUAL_EVENT, callback);
  return () => emitter.off(MANUAL_EVENT, callback);
}

export function notifyActivity(activity) {
  emitter.emit(ACTIVITY_EVENT, {
    ...activity,
    timestamp: activity?.timestamp || new Date().toISOString(),
  });
}

export function onActivity(callback) {
  emitter.on(ACTIVITY_EVENT, callback);
  return () => emitter.off(ACTIVITY_EVENT, callback);
}
