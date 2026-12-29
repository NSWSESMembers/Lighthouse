/** Unlike crypto.randomUUID, this also works on a page served over plain http. */
export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
