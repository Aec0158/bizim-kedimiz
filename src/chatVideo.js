// Browser-native best effort re-encoding. No server, Storage or paid APIs.
export async function compactVideo(video) {
 const canvas=document.createElement('canvas'),scale=Math.min(1,720/Math.max(video.videoWidth,video.videoHeight))
 canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale)
 if(!canvas.captureStream||!globalThis.MediaRecorder)throw new Error('Bu tarayıcı video küçültemiyor; en fazla 6 MB video seç.')
 const mime=['video/webm;codecs=vp8,opus','video/webm','video/mp4'].find(t=>MediaRecorder.isTypeSupported(t))
 if(!mime)throw new Error('Video küçültme desteklenmiyor; daha küçük video seç.')
 const stream=canvas.captureStream(24),ctx=canvas.getContext('2d'),parts=[]
 let frame,original
 try{
  if(video.captureStream){original=video.captureStream();original.getAudioTracks().forEach(t=>stream.addTrack(t))}
  const recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:900000,audioBitsPerSecond:64000})
  return await new Promise((resolve,reject)=>{
   const paint=()=>{ctx.drawImage(video,0,0,canvas.width,canvas.height);frame=requestAnimationFrame(paint)}
   recorder.ondataavailable=e=>parts.push(e.data)
   recorder.onerror=()=>reject(new Error('Video küçültülemedi; daha küçük dosya seç.'))
   recorder.onstop=()=>resolve(new Blob(parts,{type:mime.split(';')[0]}))
   video.currentTime=0;video.onended=()=>recorder.stop();recorder.start(250);paint();video.play().catch(reject)
  })
 }finally{cancelAnimationFrame(frame);stream.getTracks().forEach(t=>t.stop());original?.getTracks().forEach(t=>t.stop());video.pause()}
}
