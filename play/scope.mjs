// Requests are executed by the existing serialized GM queue. No document is stored here.
let current = null;
export const actionContext = () => current;
export async function withActionContext(context, fn) {
  const previous = current;
  current = context;
  try {
    return await fn();
  } finally {
    current = previous;
  }
}
export class MissingContext extends Error {
  constructor(message, fields = []) {
    super(message);
    this.name = "MissingContext";
    this.fields = fields;
  }
}
