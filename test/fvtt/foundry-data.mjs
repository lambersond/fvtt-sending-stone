// As much of Foundry v14's data fields and data models as dnd5e's own models need to be loaded and made
// outside it: fields that clean what they're given, give their defaults and initialize; models whose
// `_source` holds what their schema keeps, and nothing else. So a chat message made by the module or by a
// stand-in keeps here what dnd5e's schema of its type keeps, and dice-core.mjs says what the schema would
// throw away. Written from the documented behavior of the core's API, as the core isn't here: what a run
// shows of dnd5e's models is dnd5e's own, as far as this stands in for the core [core, unverified].
// Import after stub.mjs and dice-core.mjs's `foundry.utils`; dice-core.mjs does.

const u = foundry.utils
const plain = v => (v !== null) && (typeof v === 'object') && [Object.prototype, null].includes(Object.getPrototypeOf(v))
const clone = v => Array.isArray(v) ? v.map(clone) : plain(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)])) : v

// What dnd5e's models ask of `foundry.utils` and of built-ins that the stand-ins had no need of.
const missing = {
  isPlainObject: plain,
  isSubclass: (a, b) => (a === b) || (a?.prototype instanceof b),
  hasProperty: (o, path) => { let at = o; for (const k of String(path).split('.')) { if (at === null || typeof at !== 'object' || !(k in at)) return false; at = at[k] } return true },
  flattenObject(o) { const out = {}; for (const [k, v] of Object.entries(o)) { if (plain(v) && Object.keys(v).length) for (const [a, b] of Object.entries(u.flattenObject(v))) out[`${k}.${a}`] = b; else out[k] = v } return out },
  getDefiningClass: (cls, key) => { for (let c = (typeof cls === 'function') ? cls : cls.constructor; c; c = Object.getPrototypeOf(c)) if (Object.hasOwn(c, key) || Object.hasOwn(c.prototype ?? {}, key)) return c },
  iterateValues: function* (o) { yield* Object.values(o) },
  iterateEntries: function* (o) { yield* Object.entries(o) },
  objectValues: o => Object.values(o),
  invertObject: o => Object.fromEntries(Object.entries(o).map(([k, v]) => [v, k])),
  logCompatibilityWarning() {},
  parseUuid(uuid) { const parts = String(uuid ?? '').split('.'); return { type: parts.at(-2), id: parts.at(-1), uuid, primaryType: parts[0], primaryId: parts[1], embedded: parts.slice(2) } },
  buildRelativeUuid: uuid => uuid,
}
for (const [name, fn] of Object.entries(missing)) u[name] ??= fn
const define = (o, k, v) => { if (!o[k]) Object.defineProperty(o, k, { value: v, configurable: true, writable: true }) }
for (const [k, fn] of Object.entries({
  map(f) { return new Set([...this].map(f)) }, filter(f) { return new Set([...this].filter(f)) }, every(f) { return [...this].every(f) },
  isSubset(o) { return [...this].every(x => o.has(x)) }, intersects(o) { return [...this].some(x => o.has(x)) },
  equals(o) { return (this.size === o.size) && [...this].every(x => o.has(x)) }, toObject() { return [...this] },
})) define(Set.prototype, k, fn)
define(Array.prototype, 'equals', function (o) { return (this.length === o.length) && this.every((x, i) => x === o[i]) })
define(Map.prototype, 'getOrInsert', function (k, v) { if (!this.has(k)) this.set(k, v); return this.get(k) })
define(Map.prototype, 'getOrInsertComputed', function (k, f) { if (!this.has(k)) this.set(k, f(k)); return this.get(k) })
define(String.prototype, 'slugify', function () { return this.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') })
define(String.prototype, 'titleCase', function () { return this.split(' ').map(w => w.capitalize()).join(' ') })
define(Number.prototype, 'signedString', function () { return this < 0 ? String(this) : `+${this}` })
Array.fromRange ??= (n, s = 0) => Array.from({ length: n }, (_, i) => i + s)

/* ---- Fields ---- */
class DataField {
  static recursive = false
  static get _defaults() { return { required: false, nullable: false, initial: undefined, readonly: false, label: '', hint: '', persisted: true } }
  constructor(options = {}, { name, parent } = {}) {
    this.name = name; this.parent = parent; this.options = options
    const defaults = this.constructor._defaults
    for (const k in defaults) this[k] = defaults[k]
    for (const [k, v] of Object.entries(options)) this[k] = v
  }
  get fieldPath() { return [this.parent?.fieldPath, this.name].filter(Boolean).join('.') }
  getInitialValue(data) { return (this.initial instanceof Function) ? this.initial(data) : clone(this.initial) }
  clean(value, options = {}, _state = {}) {
    if (value === undefined) { const given = this.getInitialValue(_state.source ?? {}); return (given === undefined) ? undefined : given }
    if (value === null) return this.nullable ? null : this.getInitialValue(_state.source ?? {})
    return this._cleanType(this._cast(value), options, _state)
  }
  _cast(value) { return value }
  _cleanType(value) { return value }
  _validateType() {}
  validate() {}
  initialize(value) { return value }
  toObject(value) { return value }
  toFormGroup() {} _toInput() {} toInput() {}
}
class SchemaField extends DataField {
  static recursive = true
  static get _defaults() { return { ...super._defaults, required: true, nullable: false, initial() { return this.clean({}) } } }
  constructor(fields, options, context) {
    super(options, context)
    this.fields = {}
    for (const [name, field] of Object.entries(fields)) { if (!(field instanceof DataField)) throw new Error(`${name} isn't a field`); field.name = name; field.parent = this; this.fields[name] = field }
  }
  get(name) { return this.fields[name] } has(name) { return name in this.fields }
  keys() { return Object.keys(this.fields) } values() { return Object.values(this.fields) } entries() { return Object.entries(this.fields) }
  *[Symbol.iterator]() { yield* Object.values(this.fields) }
  getField(path) { const [first, ...rest] = Array.isArray(path) ? path : String(path).split('.'); const f = this.fields[first]; return rest.length ? f?.getField?.(rest) ?? f : f }
  getInitialValue(data) { return ('initial' in this.options) ? ((this.initial instanceof Function) ? this.initial.call(this, data) : clone(this.initial)) : this._cleanType({}) }
  _cleanType(data, options = {}, _state = {}) {
    data = plain(data) ? data : {}
    const out = {}
    for (const [k, f] of Object.entries(this.fields)) { const v = f.clean(data[k], options, { ..._state, source: data }); out[k] = v }
    return out
  }
  initialize(value, model, options = {}) {
    if (!value) return value
    const out = {}
    for (const [k, f] of Object.entries(this.fields)) { const v = f.initialize(value[k], model, options); if (typeof v === 'function') Object.defineProperty(out, k, { get: v, enumerable: true, configurable: true }); else out[k] = v }
    return out
  }
  toObject(value) { if (value == null) return value; const out = {}; for (const [k, f] of Object.entries(this.fields)) out[k] = f.toObject(value[k]); return out }
}
class BooleanField extends DataField { static get _defaults() { return { ...super._defaults, required: true, initial: false } } _cast(v) { return typeof v === 'string' ? v === 'true' : !!v } }
class NumberField extends DataField {
  static get _defaults() { return { ...super._defaults, nullable: true, initial: null } }
  constructor(options = {}, context) { super(options, context); if ((this.nullable === false) && !('initial' in options)) this.initial = options.min > 0 ? options.min : 0 }
  _cast(v) { return Number(v) } _cleanType(v) { if (this.integer) v = Math.round(v); if (Number.isFinite(this.min)) v = Math.max(v, this.min); if (Number.isFinite(this.max)) v = Math.min(v, this.max); return v }
}
class StringField extends DataField {
  static get _defaults() { return { ...super._defaults, blank: true, trim: true } }
  constructor(options = {}, context) {
    super(options, context)
    if (options.choices && !('blank' in options)) this.blank = false
    if (!('initial' in options)) this.initial = !this.required ? undefined : this.blank ? '' : this.nullable ? null : undefined
    if (!('initial' in options) && !options.required && this.blank && !('required' in options)) this.initial = undefined
  }
  _cast(v) { return String(v) }
  _cleanType(v) { v = this.trim ? v.trim() : v; if (v === '' && !this.blank) return this.nullable ? null : this.getInitialValue({}); if (this.choices) { const c = this.choices instanceof Function ? this.choices() : this.choices; const ok = Array.isArray(c) ? c.includes(v) : (v in c); if (!ok && v !== '') throw new Error(`${this.fieldPath}: ${v} is not a valid choice`) } return v }
}
class HTMLField extends StringField { static get _defaults() { return { ...super._defaults, required: true, blank: true } } }
class FilePathField extends StringField { static get _defaults() { return { ...super._defaults, nullable: true, blank: false, initial: null } } constructor(o = {}, c) { super(o, c); if (!('initial' in o)) this.initial = null } }
class ColorField extends StringField {} class AlphaField extends NumberField {} class AngleField extends NumberField {}
class JSONField extends StringField { initialize(v) { try { return v == null ? v : JSON.parse(v) } catch { return {} } } }
class JavaScriptField extends StringField {}
class ObjectField extends DataField { static get _defaults() { return { ...super._defaults, required: true, nullable: false } } getInitialValue(d) { return ('initial' in this.options) ? super.getInitialValue(d) : {} } initialize(v) { return clone(v) } toObject(v) { return clone(v) } _cast(v) { return v } }
class TypedObjectField extends ObjectField {
  static recursive = true
  constructor(element, options, context) { super(options, context); this.element = element; element.parent = this }
  _cleanType(v, options, _state) { return Object.fromEntries(Object.entries(v ?? {}).map(([k, x]) => [k, this.element.clean(x, options, _state)])) }
  initialize(v, model, options = {}) { return v ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, this.element.initialize(x, model, options)])) : v }
  toObject(v) { return v ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, this.element.toObject(x)])) : v }
}
class ArrayField extends DataField {
  static recursive = true
  static get _defaults() { return { ...super._defaults, required: true, nullable: false, empty: true } }
  constructor(element, options, context) { super(options, context); this.element = element; if (element instanceof DataField) { element.parent = this; element.name = 'element' } }
  getInitialValue(d) { return ('initial' in this.options) ? super.getInitialValue(d) : [] }
  _cast(v) { return Array.isArray(v) ? v : (v instanceof Set) ? [...v] : plain(v) ? Object.values(v) : [v] }
  _cleanType(v, options, _state) { return v.map(x => this.element.clean(x, options, _state)) }
  initialize(v, model, options = {}) { return v ? v.map(x => this.element.initialize(x, model, options)) : v }
  toObject(v) { return v ? [...v].map(x => this.element.toObject(x)) : v }
}
class SetField extends ArrayField { initialize(v, model, options) { return v ? new Set(super.initialize(v, model, options)) : v } }
class DocumentIdField extends StringField { static get _defaults() { return { ...super._defaults, required: true, blank: false, nullable: true, initial: null } } constructor(o = {}, c) { super(o, c); if (!('initial' in o)) this.initial = null } }
class DocumentUUIDField extends StringField { static get _defaults() { return { ...super._defaults, required: true, blank: false, nullable: true, initial: null } } constructor(o = {}, c) { super(o, c); if (!('initial' in o)) this.initial = null } }
/** As the core's: the id in the source; the document it names, once the model is made, read as it's asked. */
class ForeignDocumentField extends DocumentIdField {
  constructor(model, options = {}, context) { super(options, context); this.model = model; this.idOnly = options.idOnly === true }
  _cast(v) { return (typeof v === 'string') ? v : v?._id ?? v?.id ?? null }
  initialize(v) { if (this.idOnly || !v) return v; const all = { ChatMessage: 'messages', Actor: 'actors', User: 'users', Item: 'items' }[this.model.documentName]; return () => game[all]?.get(v) ?? null }
  toObject(v) { return v?.id ?? v ?? null }
}
class EmbeddedDataField extends SchemaField {
  constructor(model, options, context) { super(model.defineSchema(), options, context); this.model = model }
  initialize(v, model, options = {}) { return v ? new this.model(v, { parent: model, ...options }) : v }
  toObject(v) { return v?.toObject ? v.toObject(false) : v }
}
class EmbeddedCollectionField extends ArrayField {}
class TypedSchemaField extends DataField {
  static recursive = true
  static get _defaults() { return { ...super._defaults, required: true } }
  constructor(types, options, context) {
    super(options, context)
    this.types = {}
    for (const [type, given] of Object.entries(types)) {
      const field = (given instanceof SchemaField) ? given : (typeof given === 'function') ? new EmbeddedDataField(given) : new SchemaField(given)
      field.fields.type ??= Object.assign(new StringField({ required: true, blank: false, initial: type }), { name: 'type', parent: field })
      field.name = type; field.parent = this
      this.types[type] = field
    }
  }
  _cleanType(v, options, _state) { const f = this.types[v?.type]; if (!f) throw new Error(`${this.fieldPath}: ${v?.type} is not a valid type`); return f._cleanType(v, options, _state) }
  initialize(v, model, options = {}) { return this.types[v?.type]?.initialize(v, model, options) }
  toObject(v) { return this.types[v?.type]?.toObject(v) ?? v }
}
class TypeDataField extends ObjectField {}
class DocumentFlagsField extends TypedObjectField { constructor(options, context) { super(new ObjectField(), options, context) } }
class DocumentStatsField extends ObjectField {} class DocumentOwnershipField extends ObjectField {}
class IntegerSortField extends NumberField {} class AnyField extends DataField {}
Object.assign(foundry.data.fields, { DataField, SchemaField, BooleanField, NumberField, StringField, HTMLField, FilePathField, ColorField, AlphaField, AngleField,
  JSONField, JavaScriptField, ObjectField, TypedObjectField, ArrayField, SetField, DocumentIdField, DocumentUUIDField, ForeignDocumentField, EmbeddedDataField,
  EmbeddedCollectionField, TypedSchemaField, TypeDataField, DocumentFlagsField, DocumentStatsField, DocumentOwnershipField, IntegerSortField, AnyField })

/* ---- Models ---- */
class DataModel {
  constructor(data = {}, { parent = null, ...options } = {}) {
    Object.defineProperty(this, 'parent', { value: parent, configurable: true, writable: true })
    data = clone(data)
    this.constructor.migrateData(data)
    data = this.constructor.cleanData(data, options)
    this.constructor.validateJoint(data)
    Object.defineProperty(this, '_source', { value: data, configurable: true, writable: true })
    this._configure?.(options)
    this._initialize(options)
  }
  static get schema() { if (!Object.hasOwn(this, '_schema')) { const s = new SchemaField(this.defineSchema()); s.model = this; Object.defineProperty(this, '_schema', { value: s, configurable: true }) } return this._schema }
  get schema() { return this.constructor.schema }
  static defineSchema() { return {} }
  static migrateData(s) { return s } static shimData(d) { return d } static validateJoint() {}
  static cleanData(source = {}, options, _state) { return this.schema._cleanType(source, options, _state) }
  static *_initializationOrder() { yield* this.schema.entries() }
  _initialize(options = {}) {
    for (const [k, f] of this.constructor._initializationOrder()) {
      const v = f.initialize(this._source[k], this, options)
      if (typeof v === 'function') Object.defineProperty(this, k, { get: v, set() {}, enumerable: true, configurable: true })
      else Object.defineProperty(this, k, { value: v, enumerable: true, configurable: true, writable: true })
    }
  }
  reset() { this._initialize() }
  updateSource(changes) { const given = u.expandObject(changes); this._source = this.constructor.cleanData(u.mergeObject(clone(this._source), given)); this._initialize(); return given }
  validate() { return true }
  toObject(source = true) { if (source) return clone(this._source); const out = {}; for (const [k, f] of this.schema.entries()) out[k] = f.toObject(this[k]); return out }
  toJSON() { return this.toObject(true) }
  clone(changes = {}) { return new this.constructor(u.mergeObject(this.toObject(), changes), { parent: this.parent }) }
  static fromSource(s, c) { return new this(s, c) }
  static LOCALIZATION_PREFIXES = []
}
class TypeDataModel extends DataModel {
  prepareBaseData() {} prepareDerivedData() {}
  async _preCreate() {} _onCreate() {} async _preUpdate() {} _onUpdate() {} async _preDelete() {} _onDelete() {}
}
foundry.abstract = { ...foundry.abstract, DataModel, TypeDataModel }
globalThis._replace ??= value => value

/* ---- What dnd5e's scripts ask of the core as they load ---- */
foundry.helpers ??= {}
foundry.helpers.interaction ??= { KeyboardManager: { MODIFIER_CODES: { Control: [], Shift: [], Alt: [] }, MODIFIER_KEYS: { CONTROL: 'Control', SHIFT: 'Shift', ALT: 'Alt' } } }
foundry.helpers.Localization ??= { localizeDataModel() {}, localizeSchema() {} }
foundry.applications.ux.TextEditor ??= { implementation: { enrichHTML: async html => html, getDragEventData: () => ({}) } }
foundry.data.CalendarData ??= class extends DataModel {}
