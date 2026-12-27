/** A generation belongs to one browser session, never to a later sign-in. */
let generation = 0;
let rejected = false;
let onRejected: (() => void) | undefined;
export const sessionWasRejected = () => rejected;
export const sessionGeneration = () => generation;
export const isCurrentSession = (value: number) => value === generation;
export function beginSession() {
    rejected = false;
    return ++generation;
}
export function configureSessionRecovery(handler: () => void) {
    onRejected = handler;
}
export function rejectSession(origin = generation): boolean {
    if (rejected || origin !== generation)
        return false;
    rejected = true;
    generation++;
    onRejected?.();
    return true;
}
