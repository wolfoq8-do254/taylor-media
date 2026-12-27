'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('taylor', { version: (process.argv.find(a => a.startsWith('--tm-version=')) || '=').split('=')[1], onUpdate: f => { ipcRenderer.on('update', (_, m) => f(m)); }, check: () => ipcRenderer.send('check'), install: () => ipcRenderer.send('install') });
