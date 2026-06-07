import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('electron', {
  listDisplays: () => ipcRenderer.invoke('displays:list'),
  getExclusiveState: () => ipcRenderer.invoke('exclusive:state'),
  startExclusive: (displayId: number) => ipcRenderer.invoke('exclusive:start', displayId),
  stopExclusive: () => ipcRenderer.invoke('exclusive:stop'),
  onExclusiveStateChanged: (callback: (state: { displayId: number | null }) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: { displayId: number | null }) => {
      callback(state)
    }

    ipcRenderer.on('exclusive:state-changed', listener)

    return () => {
      ipcRenderer.removeListener('exclusive:state-changed', listener)
    }
  }
})
