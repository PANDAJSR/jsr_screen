export {}

declare global {
  interface DisplayInfo {
    id: number
    label: string
    isPrimary: boolean
    bounds: {
      x: number
      y: number
      width: number
      height: number
    }
    workArea: {
      x: number
      y: number
      width: number
      height: number
    }
    scaleFactor: number
  }

  interface ExclusiveState {
    displayId: number | null
  }

  interface Window {
    electron: {
      listDisplays: () => Promise<DisplayInfo[]>
      getExclusiveState: () => Promise<ExclusiveState>
      startExclusive: (displayId: number) => Promise<ExclusiveState>
      stopExclusive: () => Promise<ExclusiveState>
      onExclusiveStateChanged: (callback: (state: ExclusiveState) => void) => () => void
    }
  }
}
