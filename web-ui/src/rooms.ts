/**
 * Die vier festen Raeume aus Spezifikation 4.4.
 *
 * Die UUIDs stehen fest im Code und nicht in der Datenbank, weil es laut
 * Auftrag kein Anlegen von Raeumen gibt. Feste Kennungen sind ausserdem
 * noetig, damit zwei Browserfenster ohne Absprache im selben Raum landen.
 */
export interface Room {
  /** Die roomId, die an den chat-service geht. */
  id: string
  /** Was die Benutzerin sieht. */
  name: string
}

export const ROOMS: Room[] = [
  { id: 'b49adbc3-ac2e-4cad-8906-bf2979ba9120', name: 'Raum A' },
  { id: '6159d416-c134-4e79-965f-0d4ea7be27dc', name: 'Raum B' },
  { id: '3ceb84a1-003f-4133-b11a-97647ff56b88', name: 'Raum C' },
  { id: '28cc055b-c6b5-483e-b8fd-eaff8f4e9039', name: 'Raum D' }
]

/**
 * Sucht einen Raum anhand seiner Kennung.
 *
 * Gibt null zurueck, wenn es ihn nicht gibt — das kann nur passieren,
 * wenn jemand von Hand an der Adresse schraubt.
 */
export function findRoom(roomId: string): Room | null {
  for (const room of ROOMS) {
    if (room.id === roomId) {
      return room
    }
  }
  return null
}
