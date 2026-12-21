export enum VMEndpoint {
  RENDER = "qrender",
  FUNCTION_SIGNATURES = "qfuncs",
  EVALUATE = "qeval",
  EVALUATE_JSON = "qeval_json",
  FILE_CONTENT = "qfile",
  DOC = "qdoc",
  STORAGE = "qstorage",
  PATHS = "qpaths",
  PACKAGE_JSON = "qpkg_json",
  OBJECT_JSON = "qobject_json",
  TYPE_JSON = "qtype_json",
  PACKAGE_META = "qpkgmeta_json",
  INERT_PATHS = "qinertpaths",
}

export enum ParamsEndpoint {
  STORAGE_PRICE = "vm:p:storage_price",
}
