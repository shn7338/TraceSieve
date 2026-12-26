import {readFileSync as read,writeFileSync as write} from 'node:fs'
const html=read('ui.html.in','utf8').replace('/* ENGINE */',()=>read('core.mjs','utf8').replace(/^export /gm,''))
write('index.html',html)
