/*
 * Стани рейсу (кінцевий автомат Trip).
 *
 *   walk ⇄ drive          сісти / вийти з буса (F)
 *   walk|drive → map      карта (M), назад у той самий режим
 *   walk|drive|map → pause → назад (Esc)
 *   drive → inspection    під'їхав до шлагбаума повільно
 *   inspection → drive    документи / хабар / прорив
 *   drive → recover → drive   евакуація (R)
 *   будь-який активний → result   фініш, перехоплення, поломка, провал огляду
 */
export const TripState = Object.freeze({
  WALK: "walk",
  DRIVE: "drive",
  MAP: "map",
  PAUSE: "pause",
  INSPECTION: "inspection",
  RECOVER: "recover",
  RESULT: "result",
});

/** Стани, у яких іде симуляція й гравець керує бусом чи героєм. */
export const isActiveState = (state) =>
  state === TripState.DRIVE || state === TripState.WALK;
