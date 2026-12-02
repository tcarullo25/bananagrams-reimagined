/** Player tokens are kept per room code so a refresh or dropped connection can rejoin (DESIGN.md §8.4). */
const tokenKey = (code: string) => `tileparty:token:${code.toUpperCase()}`

export const session = {
  token: (code: string) => localStorage.getItem(tokenKey(code)),
  saveToken: (code: string, token: string) => localStorage.setItem(tokenKey(code), token),
  forget: (code: string) => localStorage.removeItem(tokenKey(code)),

  /** The current Solo room, so refreshing /solo resumes the game. */
  soloRoom: () => sessionStorage.getItem('tileparty:solo'),
  saveSoloRoom: (code: string) => sessionStorage.setItem('tileparty:solo', code),
  clearSoloRoom: () => sessionStorage.removeItem('tileparty:solo'),
}
