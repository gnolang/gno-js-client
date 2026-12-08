export interface FunctionSignature {
  FuncName: string
  Params: NamedType[]
  Results: NamedType[]
}

export interface NamedType {
  Name: string
  Type: string
  Value: string
}

export interface TypedValueJSON {
  T?: unknown
  V?: unknown
  N?: string
}

export interface EvalJSONResult {
  results: TypedValueJSON[]
  /** Set when the last result is an error. It can be "", so compare with undefined. */
  "@error"?: string
}

export interface RealmStorage {
  /** uint64 values use bigint, matching decodeTypedValue's 64-bit integers. */
  storage: bigint
  deposit: bigint
}

/** Raw amino JSON from gnovm/pkg/doc.JSONDocumentation. Nil slices remain null; Go int lines are strings. */
export interface PackageDocumentation {
  package_path: string
  package_line: string
  package_doc: string
  imports?: string[]
  bugs: string[] | null
  values: DocumentationValueDecl[] | null
  funcs: DocumentationFunction[] | null
  types: DocumentationType[] | null
}

export interface DocumentationValueDecl {
  signature: string
  const: boolean
  values: DocumentationValue[] | null
  doc: string
  file?: string
  line?: string
}

export interface DocumentationValue {
  name: string
  doc: string
  type: string
}

export interface DocumentationField {
  name: string
  type: string
  doc: string
}

export interface DocumentationFunction {
  type: string
  name: string
  crossing: boolean
  signature: string
  doc: string
  params: DocumentationField[] | null
  results: DocumentationField[] | null
  file?: string
  line?: string
}

export interface DocumentationInterfaceElement {
  method?: DocumentationFunction
  type?: string
}

export interface DocumentationType {
  name: string
  type: string
  doc: string
  alias: boolean
  kind: string
  inter_elems?: DocumentationInterfaceElement[]
  fields?: DocumentationField[]
  file?: string
  line?: string
}

/** vm/keeper.go QueryPkg pairs names[i] with the raw amino TypedValue at values[i]. */
export interface PackageJSON {
  names: string[]
  values: TypedValueJSON[]
}

/** vm/keeper.go QueryObjectJSON wraps an amino JSON value with a top-level "@type". */
export interface ObjectJSON {
  objectid: string
  value: unknown
}

/**
 * QueryType wraps the bounded marshalTypeJSON encoding. It omits method sets and function/interface
 * signatures and encodes types deeper than depth 8 (root 0) as null.
 */
export interface TypeJSON {
  typeid: string
  type: unknown
}

export type PackageMetaStatus = "live" | "inert" | "absent";

/** Raw JSON from gno.land/pkg/sdk/vm.PackageMeta. Optional fields are omitted when unset; missing paths return `{ path, status: "absent" }`. */
export interface PackageMeta {
  path: string
  status: PackageMetaStatus
  creator?: string
  /** Block the package was submitted in, not the one that activated it. */
  height?: number
  max_deposit?: string
  /** Why the package is not live yet. Also set on a `live` path whose pending submission can never be enabled. */
  reason?: string
  /** A submission awaits an approver. Can be `true` on a `live` private realm with a redeploy parked over it. */
  pending?: boolean
}
