const { contextBridge } = require('electron');
// jtDesktop: lets live/ know it is running inside the JazzTown CityLifer wrap (F11 is then the host's).
// v3.01 openListen: the music bar's service buttons hand their search page to the host, which opens it in the system
// browser (shell.openExternal). Only https pages on the listening services pass (desktop/main.js LISTEN_HOST).
const { ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('jtDesktop', { host: 'electron', product: 'JazzTown CityLifer', openListen: (url, label) => ipcRenderer.invoke('jt-open-listen', String(url || ''), String(label || '')) });
