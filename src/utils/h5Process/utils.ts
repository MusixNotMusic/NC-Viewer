export function isH5File(u8Data: Uint8Array): boolean {
  return u8Data[0] === 0x89 && u8Data[1] === 0x48 && u8Data[2] === 0x44 && u8Data[3] === 0x46;
}