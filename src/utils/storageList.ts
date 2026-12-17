export const storageListRequestConfig = (refresh = false) =>
  refresh ? { params: { refresh: true } } : undefined
