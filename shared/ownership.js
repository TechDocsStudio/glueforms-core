export const VERSION = "0.2.0";
const registryKey = Symbol.for("glueforms.public.date-fields.ownership");
export function acquire(root, kind, create) {
  const document = root?.nodeType === 9 ? root : root?.ownerDocument;
  const view = document?.defaultView;
  if (!view || !(root instanceof view.Document || root instanceof view.Element))
    throw new TypeError("GlueForms init requires a Document or Element root.");
  let registry = document[registryKey];
  if (
    registry &&
    (registry.version !== VERSION || !(registry.owners instanceof Map))
  )
    throw new Error(
      "An incompatible GlueForms version already owns this document.",
    );
  if (registry)
    for (const [other, record] of registry.owners) {
      if (root === other && record.kind === kind && kind === "core")
        return record.handle;
      if (
        root === other ||
        view.Node.prototype.contains.call(root, other) ||
        view.Node.prototype.contains.call(other, root)
      )
        throw new Error(
          "GlueForms roots overlap. Dispose the existing owner before initializing this root.",
        );
    }
  else {
    registry = { version: VERSION, owners: new Map() };
    Object.defineProperty(document, registryKey, {
      value: registry,
      configurable: true,
    });
  }
  const release = () => {
    registry.owners.delete(root);
    if (!registry.owners.size && document[registryKey] === registry)
      delete document[registryKey];
  };
  const record = { kind, handle: null };
  registry.owners.set(root, record);
  try {
    record.handle = create(document, view, release);
    return record.handle;
  } catch (error) {
    release();
    throw error;
  }
}
