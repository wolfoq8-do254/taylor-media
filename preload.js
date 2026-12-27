'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('taylor', { version: (process.argv.find(a => a.startsWith('--tm-version=')) || '=').split('=')[1], onUpdate: f => { ipcRenderer.on('update', (_, m) => f(m)); }, hello: () => ipcRenderer.send('hello'), quit: () => ipcRenderer.send('quit'), onClosing: f => { ipcRenderer.on('closing', () => f()); }, closeAck: () => ipcRenderer.send('close-ack'), closeOk: () => ipcRenderer.send('close-ok'), check: () => ipcRenderer.send('check'), install: () => ipcRenderer.send('install') });
