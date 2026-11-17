import base from './playwright.config.mjs'
export default {...base,testMatch:'**/mesajlasma.spec.mjs',use:{...base.use,baseURL:'http://127.0.0.1:4187'},webServer:{...base.webServer,command:'./node_modules/.bin/vite build --outDir .chat-dist && ./node_modules/.bin/vite preview --outDir .chat-dist --host 127.0.0.1 --port 4187 --strictPort',url:'http://127.0.0.1:4187',reuseExistingServer:false}}
