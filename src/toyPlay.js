// Local intent only. The visible, painted house consumes it once; tab switches cannot lose it.
let request=null,sequence=0
export function requestToyPlay(toy){request={toy,token:++sequence};return request}
export const pendingToyPlay=()=>request
export function acknowledgeToyPlay(token){if(request?.token===token)request=null}
