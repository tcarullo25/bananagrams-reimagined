/** Player tokens are kept per room code so a refresh or dropped connection can rejoin (DESIGN.md §8.4). */
const tokenKey = (code: string) => `tileparty:token:${code.toUpperCase()}`

export const session = {
  token: (code: string) => localStorage.getItem(tokenKey(code)),
  saveToken: (code: string, token: string) => localStorage.setItem(tokenKey(code), token),
  forget: (code: string) => localStorage.removeItem(tokenKey(code)),

  /** Display name for online rooms, remembered between visits. */
  name: () => localStorage.getItem('tileparty:name'),
  saveName: (name: string) => localStorage.setItem('tileparty:name', name),

  /** The room this browser hosts on a TV, so refreshing /host keeps the same room. */
  hostRoom: () => sessionStorage.getItem('tileparty:host'),
  saveHostRoom: (code: string) => sessionStorage.setItem('tileparty:host', code),
  clearHostRoom: () => sessionStorage.removeItem('tileparty:host'),

  /** "Just watch" choice per room code (join as a spectator). */
  watching: (code: string) => localStorage.getItem(`tileparty:watch:${code.toUpperCase()}`) === '1',
  setWatching: (code: string, on: boolean) =>
    on ? localStorage.setItem(`tileparty:watch:${code.toUpperCase()}`, '1') : localStorage.removeItem(`tileparty:watch:${code.toUpperCase()}`),

  /** The current Solo room, so refreshing /solo resumes the game. */
  soloRoom: () => sessionStorage.getItem('tileparty:solo'),
  saveSoloRoom: (code: string) => sessionStorage.setItem('tileparty:solo', code),
  clearSoloRoom: () => sessionStorage.removeItem('tileparty:solo'),
}
